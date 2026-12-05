import request from "supertest";
import { createApp } from "../../test/util/testServer";
import { createMockHost } from "../../model/test/util/mockHost";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import Day from "../../model/daySchema";
import { applyGuestCredit, guestCreditSummary, CREDIT_FEE_LABEL } from "../../util/guestCredit";
import { dayKey } from "../../util/arrivingGuests";

// A guest's credit (host, 2026-12-05): Alaa was owed $25 for being moved from
// King and Queen to Chill, and it has to come off his next stay by itself.
//
// What is LEFT is never stored — it is what was given less the "Credit" lines
// on his stays — so these tests are mostly about the paths that change a stay
// and must not lose or double the credit: booking, saving fees, unbooking.

const BOOK = `
  mutation ($calendar: String!, $date: String!, $guest: String!, $room: String!, $duration: Int!, $reserved: Boolean) {
    bookDays(calendar: $calendar, date: $date, guest: $guest, room: $room, duration: $duration,
             numberOfGuests: 1, isAirBnB: false, reserved: $reserved) { date }
  }`;
const FEES = `
  mutation ($id: String!, $fees: [FeeInput!]!) { updateBookingFees(_id: $id, fees: $fees) { date } }`;
const UNBOOK = `mutation ($id: String!) { unbookGuest(_id: $id) { date } }`;

describe("guest credit", () => {
  let app: any;
  let calendarId: string;
  let roomId: string;
  let guestId: string;
  let hostId: any;

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(async () => {
    const host = await createMockHost(`credit-${Date.now()}@example.com`);
    hostId = host._id;
    calendarId = (await new Calendar({ host: host._id }).save())._id.toString();
    roomId = (await new Room({ host: host._id, name: "Chill", price: 100, roomCode: "C1" }).save())._id.toString();
    guestId = (await new Guest({ name: "Alaa", phone: "4085550101", host: host._id }).save())._id.toString();
  });

  const gql = (query: string, variables: object) => request(app).post("/graphql").send({ query, variables });
  const book = (date: string, duration: number, reserved = false) =>
    gql(BOOK, { calendar: calendarId, date, guest: guestId, room: roomId, duration, reserved });
  const give = async (amount: number) => {
    await Guest.updateOne({ _id: guestId }, { $inc: { creditGranted: amount } });
    await applyGuestCredit(guestId);
  };
  const stayFees = async (date: string) => {
    // By calendar day, not by an exact instant: bookDays stores the night at
    // the server's local midnight, which is only 00:00Z on a UTC machine.
    const days: any[] = await Day.find({ calendar: calendarId }).lean();
    const day = days.find((d) => dayKey(d.date) === date);
    const b = day?.bookings?.find((x: any) => String(x.guest) === guestId);
    return { id: String(b?._id ?? ""), fees: (b?.fees ?? []) as { label: string; amount: number }[] };
  };
  const creditOn = async (date: string) =>
    (await stayFees(date)).fees.find((f) => f.label === CREDIT_FEE_LABEL)?.amount ?? 0;

  it("takes credit off a held stay the moment it is given, on every night", async () => {
    expect((await book("2027-01-10", 2, true)).body.errors).toBeUndefined();
    await give(25);
    expect(await creditOn("2027-01-10")).toBe(-25);
    // Fees are per stay, stored on every night.
    expect(await creditOn("2027-01-11")).toBe(-25);
    expect(await guestCreditSummary(guestId)).toMatchObject({ granted: 25, used: 25, left: 0 });
  });

  it("waits for the next booking when there is no stay to put it on", async () => {
    await give(25);
    expect((await guestCreditSummary(guestId))!.left).toBe(25);
    expect((await book("2027-02-01", 1)).body.errors).toBeUndefined();
    expect(await creditOn("2027-02-01")).toBe(-25);
    expect((await guestCreditSummary(guestId))!.left).toBe(0);
  });

  it("never takes a stay below $0, and keeps the rest for the next one", async () => {
    await book("2027-03-01", 2); // $200
    await book("2027-03-10", 1); // $100
    await give(250);
    expect(await creditOn("2027-03-01")).toBe(-200);
    expect(await creditOn("2027-03-10")).toBe(-50);
    expect((await guestCreditSummary(guestId))!.left).toBe(0);
  });

  it("gives the credit back when the stay it sat on is unbooked", async () => {
    await book("2027-04-01", 1);
    await give(25);
    const { id } = await stayFees("2027-04-01");
    expect((await gql(UNBOOK, { id })).body.errors).toBeUndefined();
    expect(await guestCreditSummary(guestId)).toMatchObject({ used: 0, left: 25 });
  });

  it("puts the credit back after the booking window saves fees without it", async () => {
    await book("2027-05-01", 1);
    await give(25);
    const { id } = await stayFees("2027-05-01");
    const res = await gql(FEES, { id, fees: [{ label: "Loyalty discount", amount: -10 }] });
    expect(res.body.errors).toBeUndefined();
    const { fees } = await stayFees("2027-05-01");
    expect(fees).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: "Loyalty discount", amount: -10 }),
        expect.objectContaining({ label: CREDIT_FEE_LABEL, amount: -25 }),
      ]),
    );
    expect((await guestCreditSummary(guestId))!.left).toBe(0);
  });

  it("leaves a $0 family stay alone", async () => {
    await Guest.updateOne({ _id: guestId }, { $set: { pricing: [{ room: roomId, price: 0 }] } });
    await book("2027-06-01", 2);
    await give(25);
    expect(await creditOn("2027-06-01")).toBe(0);
    expect((await guestCreditSummary(guestId))!.left).toBe(25);
  });

  it("never touches the AirBnB placeholder, whose stays are many people's", async () => {
    const airbnb = await new Guest({ name: "AirBnB", phone: "0000000000", host: hostId, creditGranted: 25 }).save();
    await applyGuestCredit(airbnb._id.toString());
    expect(await Day.countDocuments({ "bookings.fees.label": CREDIT_FEE_LABEL })).toBe(0);
  });
});
