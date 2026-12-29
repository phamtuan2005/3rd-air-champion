import express from "express";
import request from "supertest";
import { phoneRouter, hostRouter, resetPhoneMisses, setPhoneClock } from "../reminderPhoneRoute";
import paymentHostRoute from "../paymentHostRoute";
import Host from "../../model/hostSchema";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import LastMinuteDeal from "../../model/lastMinuteDealSchema";
import BookingRequest from "../../model/bookingRequestSchema";
import Day from "../../model/daySchema";
import Payment from "../../model/paymentSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { createBookingRequest } from "../../util/createBookingRequest";
import { dayResolvers } from "../../graphql/resolvers/day";
import { addNights, houseToday } from "../../util/houseNights";

// Host, 2026-12-24: pending requests in the To Do, with a "Payment received"
// button: "when I tap, the bookings are confirmed and text message send right
// the way to the guest". Pinned: what is listed, that one tap covers every
// stay, and that nothing is ever confirmed or texted twice.

let user: any = null;
const app = express();
app.use(express.json());
app.use("/reminder-phone", phoneRouter);
app.use((req: any, _res, next) => {
  if (user) req.user = user;
  next();
});
app.use("/reminder-phone-host", hostRouter);
app.use("/payment-host", paymentHostRoute);

const arrival = addNights(houseToday(), 10);
let seq = 0;
const house = async () => {
  seq += 1;
  const host: any = await createMockHost(`open-requests-${seq}-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  await Host.updateOne({ _id: host._id }, { $set: { calendar: calendar._id } });
  const chill: any = await new Room({ host: host._id, name: "Chill", price: 70, roomCode: "C1" }).save();
  const rostam: any = await new Guest({ name: "Rostam", phone: "(408) 555-0199", host: host._id, numberOfGuests: 1, pricing: [{ room: chill._id, price: 60 }] }).save();
  user = { hostId: String(host._id), role: "host" };
  const key = (await request(app).post("/reminder-phone-host/key").send({ confirm: true })).body.key as string;
  return { host: String(host._id), calendar: calendar._id, chill: String(chill._id), rostam: String(rostam._id), key };
};
type House = Awaited<ReturnType<typeof house>>;

const ask = (h: House, date: string, o: { duration?: number; name?: string; phone?: string } = {}) =>
  createBookingRequest({
    host: h.host, guestName: o.name ?? "Rostam", guestPhone: o.phone ?? "4085550199", date, room: h.chill, duration: o.duration ?? 1, numberOfGuests: 1,
  });
// Asked for and left to the host, as when the server may not book by itself.
const askOnly = async (h: House, date: string, o: Parameters<typeof ask>[2] = {}) => {
  process.env.AUTO_BOOK_REQUESTS = "off";
  try {
    return await ask(h, date, o);
  } finally {
    delete process.env.AUTO_BOOK_REQUESTS;
  }
};
const open = async () => (await request(app).get("/payment-host/requests")).body.requests as any[];
const tap = (r: { id: string; total: number }) => request(app).post("/payment-host/requests/paid").send({ id: r.id, total: r.total });
const bank = (key: string, amount: number, at: string) =>
  request(app).post("/reminder-phone/payment").query({ at }).set("Authorization", `Bearer ${key}`).set("Content-Type", "text/plain")
    .send(`BofA: Rostam Dinyari sent you $${amount}.00 for "Mon". STOP to end account texts`);
const confirmation = (key: string) => request(app).post("/reminder-phone/confirmation").set("Authorization", `Bearer ${key}`);
const held = async (h: House) => (await Day.find({ calendar: h.calendar }).lean()).flatMap((d: any) => d.bookings).map((b: any) => b.reserved);
// The texts the phone would send, until there is nothing left.
const texts = async (h: House) => {
  const out: string[] = [];
  for (let i = 0; i < 10; i++) {
    const { body } = await confirmation(h.key);
    if (!body.due) break;
    out.push(body.message);
  }
  return out;
};

beforeEach(() => {
  resetPhoneMisses();
  // The phone asks after a guest's texts have settled (util/autoBookTexts).
  setPhoneClock(() => new Date(Date.now() + 10_000));
  user = null;
  delete process.env.AUTO_BOOK_REQUESTS;
});

it("lists a booked request until it is paid, and one tap pays every stay and texts the guest once", async () => {
  const h = await house();
  const starts = [0, 7, 14].map((n) => addNights(arrival, n));
  for (const s of starts) await ask(h, s);
  expect(await texts(h)).toHaveLength(1); // the booking confirmation, "to pay"

  const [r, ...rest] = await open();
  expect(rest).toEqual([]);
  expect(r).toMatchObject({ waitsFor: "payment", name: "Rostam", hasPhone: true, total: 180 });
  expect(r.stays.map((s: any) => s.start)).toEqual(starts);
  expect(r.requests).toBeUndefined();

  // A double tap: one is taken, the other changes nothing.
  const both = await Promise.all([tap(r), tap(r)]);
  expect(both.map((x) => x.status).sort()).toEqual([200, 409]);
  expect(both.find((x) => x.status === 200)!.body.willText).toBe(true);
  expect((await tap(r)).status).toBe(409); // and a late one

  expect(await held(h)).toEqual([false, false, false]);
  expect(await open()).toEqual([]);
  const sent = await texts(h);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("I received your payment of $180");
  expect(sent[0].match(/1 night, Chill/g)).toHaveLength(3);
  // The reminders' macro asks elsewhere, and finds it already sent.
  expect((await request(app).post("/reminder-phone/next").set("Authorization", `Bearer ${h.key}`)).body.message ?? "").not.toContain("I received");
});

it("books an unanswered request, paid, and sends the final confirmation only", async () => {
  const h = await house();
  await askOnly(h, arrival, { duration: 2 });
  await askOnly(h, addNights(arrival, 7), { duration: 0 }); // the wish list
  const [r] = await open();
  expect(r).toMatchObject({ waitsFor: "answer", total: 120 });
  expect(r.stays.map((s: any) => s.nights)).toEqual([2, 0]);

  expect((await tap(r)).status).toBe(200);
  expect(await held(h)).toEqual([false, false]);
  const sent = await texts(h);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("I received your payment of $120");
  // The wish-list night is still the host's to answer, with nothing to pay.
  const left = await open();
  expect(left).toEqual([expect.objectContaining({ waitsFor: "answer", total: 0 })]);
  expect((await tap(left[0])).status).toBe(409);
});

// AnhTuan, 2026-12-29: each night costs a guest the lower of the deal and what
// they normally pay, loyalty taken off. The card, the booking and the text
// must say one total: the host taps on the card's, the guest pays the text's.
it.each([
  { deal: 57, total: 110 }, // above their $55: two nights at $55
  { deal: 50, total: 105 }, // below it: $50, then $55
])("asks a loyalty guest for the lower price when a deal is $$deal", async ({ deal, total }) => {
  const h = await house();
  await Guest.updateOne({ _id: h.rostam }, { $set: { loyaltyDiscountPerNight: 5 } });
  const start = addNights(houseToday(), 1);
  await LastMinuteDeal.create({ host: h.host, room: h.chill, night: start, price: deal });
  await askOnly(h, start, { duration: 2 });
  const [r] = await open();
  expect(r).toMatchObject({ waitsFor: "answer", total });
  expect((await tap(r)).status).toBe(200);
  const sent = await texts(h);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain(`I received your payment of $${total}`);
});

it("adds a guest new to the house as booking a request always does", async () => {
  const h = await house();
  await askOnly(h, arrival, { name: "Lan Pham", phone: "408-555-0177" });
  const [r] = await open();
  expect(r).toMatchObject({ name: "Lan Pham", total: 70 });
  expect((await tap(r)).body.willText).toBe(true);
  expect(await Guest.countDocuments({ host: h.host, name: "Lan Pham" })).toBe(1);
  expect((await texts(h)).join()).toContain("Hi Lan Pham,");
});

it("books none of it when one night is taken, and says which", async () => {
  const h = await house();
  await askOnly(h, arrival);
  await askOnly(h, addNights(arrival, 7));
  await dayResolvers.Mutation.bookDays(null, {
    calendar: h.calendar, date: `${addNights(arrival, 7)}T00:00:00`, guest: h.rostam, isAirBnB: false, numberOfGuests: 1, room: h.chill, duration: 1, reserved: false,
  } as any);
  const res = await tap((await open())[0]);
  expect(res.status).toBe(409);
  expect(res.body.error).toContain("Chill is not free on");
  expect(await held(h)).toEqual([false]);
  expect(await texts(h)).toEqual([]);
  expect(await BookingRequest.countDocuments({ host: h.host, status: "pending" })).toBe(2);
});

it("does nothing when the total has moved since the host looked", async () => {
  const h = await house();
  await ask(h, arrival);
  const [r] = await open();
  expect((await tap({ ...r, total: r.total + 10 })).status).toBe(409);
  expect(await held(h)).toEqual([true]);
});

it("uses the bank text that is already waiting, so it does not stay on the list", async () => {
  const h = await house();
  // Another last name than the bank's: the payment waits for the host's tap.
  await Guest.updateOne({ _id: h.rostam }, { $set: { name: "Rostam Chill" } });
  await ask(h, arrival, { duration: 2, name: "Rostam Chill" });
  await texts(h);
  await bank(h.key, 120, "2026-12-24 11:28");
  expect(await Payment.countDocuments({ host: h.host, status: "new" })).toBe(1);

  expect((await tap((await open()).find((x) => x.total === 120))).status).toBe(200);
  expect(await Payment.countDocuments({ host: h.host })).toBe(1);
  expect((await request(app).get("/payment-host")).body.payments).toEqual([]);
  expect(await texts(h)).toHaveLength(1);
});

it("knows a bank text that comes after the tap for the same money, and leaves the next stay alone", async () => {
  const h = await house();
  await ask(h, arrival);
  await texts(h);
  await tap((await open())[0]);
  expect(await texts(h)).toHaveLength(1);

  // His next request owes just as much.
  await ask(h, addNights(arrival, 7));
  await texts(h);
  expect((await bank(h.key, 60, "2026-12-24 11:40")).body).toEqual({ saved: true });
  expect(await texts(h)).toEqual([]);
  expect((await open()).map((r) => r.stays[0].start)).toEqual([addNights(arrival, 7)]);
  const [p] = (await request(app).get("/payment-host")).body.payments;
  expect(p).toMatchObject({ marked: "Rostam", suggestion: null });
});

it("leaves family's $0 stays and other houses' requests out", async () => {
  const other = await house();
  await ask(other, arrival);
  const h = await house();
  await Guest.updateOne({ _id: h.rostam }, { $set: { "pricing.0.price": 0 } });
  await ask(h, addNights(arrival, 1)); // two houses cannot share a test date
  expect(await held(h)).toEqual([true]);
  expect(await open()).toEqual([]);
  user = { hostId: h.host, role: "guest" };
  expect((await request(app).get("/payment-host/requests")).status).toBe(403);
});

it("refuses the phone's ask without its key, and waits for a text when told to", async () => {
  const h = await house();
  expect((await confirmation("nope")).status).toBe(401);
  await ask(h, arrival);
  await texts(h);
  const [r] = await open();
  const asking = confirmation(h.key).query({ wait: 10 }).then((x) => x.body);
  await new Promise((res) => setTimeout(res, 300));
  await tap(r);
  expect((await asking).message).toContain("I received your payment of $60");
}, 20_000);

// Host, 2026-12-24: "another button text the reminder", "and also show the
// promise dated to pay".
it("shows the day they promised, and texts a reminder that says it back", async () => {
  const h = await house();
  const start = addNights(arrival, 40); // a date of its own: one calendar day per date in tests
  await ask(h, start, { duration: 2 });
  await texts(h); // the booking confirmation
  const payBy = addNights(houseToday(), 3);
  await Day.updateMany({ calendar: h.calendar }, { $set: { "bookings.$[].expectedPayDate": payBy } });

  const [r] = await open();
  expect(r).toMatchObject({ waitsFor: "payment", payBy, remindedAt: null, total: 120 });
  expect((await request(app).post("/payment-host/requests/remind").send({ id: r.id })).status).toBe(200);

  const [sent, ...more] = await texts(h);
  expect(more).toEqual([]);
  expect(sent).toContain("Hi Rostam,");
  expect(sent).toContain("friendly reminder");
  expect(sent).toContain("2 nights, Chill");
  expect(sent).toContain("Total = $120");
  expect(sent).toContain("You mentioned you'd send payment by");
  // Still waiting for the money, now with the day it was reminded.
  const [after] = await open();
  expect(after.remindedAt).toBeTruthy();
  expect(await held(h)).toEqual([true, true]);
});
