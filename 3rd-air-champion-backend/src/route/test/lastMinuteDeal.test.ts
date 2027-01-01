import express from "express";
import request from "supertest";
import router, { setDealClock } from "../lastMinuteDealRoute";
import Host from "../../model/hostSchema";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import Day from "../../model/daySchema";
import BookingRequest from "../../model/bookingRequestSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { createBookingRequest } from "../../util/createBookingRequest";
import { houseToday, addNights } from "../../util/houseNights";

// A lower price on a room that is still empty tonight or in the next two
// nights. Who may set one, which TiBook shows, and that a request for it says
// so.

let user: any = null;
const app = express();
app.use(express.json());
app.use((req: any, _res, next) => {
  if (user) req.user = user;
  next();
});
app.use("/deal", router);

// 10 AM at the house on Friday Dec 11.
const FRIDAY_10AM = new Date("2026-12-11T18:00:00Z");
const TONIGHT = "2026-12-11";
const TOMORROW = "2026-12-12";

let seq = 0;
const house = async () => {
  seq += 1;
  const host: any = await createMockHost(`deal-${seq}-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  await Host.updateOne({ _id: host._id }, { $set: { calendar: calendar._id } });
  const king: any = await new Room({ host: host._id, name: "King", price: 90 }).save();
  const queen: any = await new Room({ host: host._id, name: "Queen", price: 80 }).save();
  const mai: any = await new Guest({ name: "Mai Tran", phone: "408-555-0101", host: host._id, numberOfGuests: 1 }).save();
  return { host: String(host._id), calendar, king: String(king._id), queen: String(queen._id), mai: String(mai._id) };
};

const asHost = (host: string) => (user = { hostId: host, role: "host" });
const set = (body: any) => request(app).put("/deal/set").send(body);
const list = (host: string) => request(app).post("/deal/list").send({ host });

beforeEach(() => {
  setDealClock(() => FRIDAY_10AM);
  user = null;
});

describe("setting a last-minute price", () => {
  it("puts it on the room for that night, and changes it when set again", async () => {
    const { host, king } = await house();
    asHost(host);
    expect((await set({ roomId: king, night: TONIGHT, price: 65 })).status).toBe(200);
    const again = await set({ roomId: king, night: TONIGHT, price: 59 });
    expect(again.body).toEqual({ room: king, night: TONIGHT, price: 59 });
    expect((await list(host)).body).toEqual([{ room: king, night: TONIGHT, price: 59 }]);
  });

  it("is for the host and cohosts only, not TiBook", async () => {
    const { host, king } = await house();
    user = { hostId: host, role: "TiBook" };
    expect((await set({ roomId: king, night: TONIGHT, price: 1 })).status).toBe(403);
    user = null;
    expect((await set({ roomId: king, night: TONIGHT, price: 1 })).status).toBe(401);
  });

  it("only goes on another house's room for nobody", async () => {
    const a = await house();
    const b = await house();
    asHost(a.host);
    expect((await set({ roomId: b.king, night: TONIGHT, price: 50 })).status).toBe(404);
  });

  // It began as tonight and the next two nights only. Since 2026-12-31 any
  // night to a year ahead, higher or lower (host: "when click on a day, if the
  // room is still available, we should be able to set the price for it").
  it("goes on any night from tonight to a year ahead, higher or lower", async () => {
    const { host, king } = await house();
    asHost(host);
    expect((await set({ roomId: king, night: "2026-12-13", price: 50 })).status).toBe(200);
    expect((await set({ roomId: king, night: "2026-12-14", price: 50 })).status).toBe(200);
    expect((await set({ roomId: king, night: "2027-06-20", price: 140 })).status).toBe(200);
    expect((await set({ roomId: king, night: "2027-12-10", price: 95 })).status).toBe(200);
  });

  it("refuses a night gone, or more than a year ahead", async () => {
    const { host, king } = await house();
    asHost(host);
    expect((await set({ roomId: king, night: "2026-12-10", price: 50 })).status).toBe(400);
    expect((await set({ roomId: king, night: "2027-12-12", price: 50 })).status).toBe(400);
    expect((await set({ roomId: king, night: "next friday", price: 50 })).status).toBe(400);
  });

  it("refuses a night the room is already held", async () => {
    const { host, king, queen, calendar, mai } = await house();
    asHost(host);
    const at = new Date("2027-02-03T00:00:00.000Z");
    await new Day({
      calendar: calendar._id,
      date: at,
      bookings: [{ room: king, guest: mai, duration: 1, startDate: at, endDate: at, reserved: true }],
    }).save();
    const held = await set({ roomId: king, night: "2027-02-03", price: 70 });
    expect(held.status).toBe(400);
    expect(held.body.error).toBe("That room is not free that night.");
    // The other room that night is still free to price.
    expect((await set({ roomId: queen, night: "2027-02-03", price: 70 })).status).toBe(200);
  });

  it("lists a price set far ahead, for TiBook's calendar", async () => {
    const { host, king } = await house();
    asHost(host);
    await set({ roomId: king, night: "2027-03-05", price: 120 });
    expect((await list(host)).body).toEqual([{ room: king, night: "2027-03-05", price: 120 }]);
  });

  it("refuses a price that is not whole dollars", async () => {
    const { host, king } = await house();
    asHost(host);
    expect((await set({ roomId: king, night: TONIGHT, price: 0 })).status).toBe(400);
    expect((await set({ roomId: king, night: TONIGHT, price: 49.5 })).status).toBe(400);
  });

  it("comes off when cleared", async () => {
    const { host, king } = await house();
    asHost(host);
    await set({ roomId: king, night: TONIGHT, price: 59 });
    expect((await request(app).post("/deal/clear").send({ roomId: king, night: TONIGHT })).status).toBe(200);
    expect((await list(host)).body).toEqual([]);
  });
});

describe("what TiBook shows", () => {
  it("lists the deals for anyone signed in, TiBook included", async () => {
    const { host, king, queen } = await house();
    asHost(host);
    await set({ roomId: queen, night: TOMORROW, price: 55 });
    await set({ roomId: king, night: TONIGHT, price: 59 });
    user = { hostId: "someone", role: "TiBook" };
    expect((await list(host)).body).toEqual([
      { room: king, night: TONIGHT, price: 59 },
      { room: queen, night: TOMORROW, price: 55 },
    ]);
  });

  it("drops a deal once its room is booked or held that night", async () => {
    const { host, king, queen, calendar, mai } = await house();
    asHost(host);
    await set({ roomId: king, night: TONIGHT, price: 59 });
    await set({ roomId: queen, night: TONIGHT, price: 55 });
    const at = new Date(`${TONIGHT}T00:00:00.000Z`);
    await new Day({
      calendar: calendar._id,
      date: at,
      bookings: [{ room: king, guest: mai, duration: 1, startDate: at, endDate: at, reserved: true }],
    }).save();
    expect((await list(host)).body).toEqual([{ room: queen, night: TONIGHT, price: 55 }]);
  });

  it("drops a deal whose night has passed", async () => {
    const { host, king } = await house();
    asHost(host);
    await set({ roomId: king, night: TONIGHT, price: 59 });
    setDealClock(() => new Date("2026-12-12T18:00:00Z"));
    expect((await list(host)).body).toEqual([]);
  });
});

describe("a booking request for a deal night", () => {
  it("tells the host the price that was offered", async () => {
    // The request reads the real clock, so the deal goes on the real tonight.
    const today = houseToday();
    setDealClock(() => new Date());
    const { host, king, queen } = await house();
    asHost(host);
    await set({ roomId: king, night: today, price: 59 });
    const base = { host, guestName: "Lan", guestPhone: "408-555-0303", duration: 2, numberOfGuests: 1, notes: "Arriving late" };
    const onDeal: any = await createBookingRequest({ ...base, room: king, date: today });
    expect(onDeal.notes).toBe(`Arriving late\nLast-minute deal: $59 for the night of ${today}`);
    const otherRoom: any = await createBookingRequest({ ...base, room: queen, date: today });
    expect(otherRoom.notes).toBe("Arriving late");
    const otherNight: any = await createBookingRequest({ ...base, room: king, date: addNights(today, 1) });
    expect(otherNight.notes).toBe("Arriving late");
    expect(await BookingRequest.countDocuments({ host })).toBe(3);
  });

  it("finds the deal when the date arrives as a Date, as the GraphQL mutation hands it over", async () => {
    // TiBook's form and TT book through the mutation, whose Date scalar turns
    // "2026-12-13" into a Date. The first version read it with String() and
    // never matched, so those requests reached the host with no deal price.
    const today = houseToday();
    setDealClock(() => new Date());
    const { host, king } = await house();
    asHost(host);
    await set({ roomId: king, night: today, price: 59 });
    const r: any = await createBookingRequest({
      host, guestName: "Minh", guestPhone: "408-555-0404", duration: 1, numberOfGuests: 1,
      room: king, date: new Date(`${today}T00:00:00Z`) as any,
    });
    expect(r.notes).toBe(`Last-minute deal: $59 for the night of ${today}`);
  });
});
