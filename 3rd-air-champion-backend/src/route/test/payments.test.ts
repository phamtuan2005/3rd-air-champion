import express from "express";
import request from "supertest";
import { phoneRouter, hostRouter, resetPhoneMisses, setPhoneClock } from "../reminderPhoneRoute";
import paymentHostRoute from "../paymentHostRoute";
import Host from "../../model/hostSchema";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import BookingRequest from "../../model/bookingRequestSchema";
import Day from "../../model/daySchema";
import Payment from "../../model/paymentSchema";
import PushSubscription from "../../model/pushSubscriptionSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { dayResolvers } from "../../graphql/resolvers/day";
import { addNights, houseToday, keyOf } from "../../util/houseNights";
import { setPushSender } from "../../util/pushAlert";

// Host, 2026-12-20: the bank texts the phone, the phone tells TiMag, the host
// taps once, the stay is paid and the guest gets the final confirmation.
// Host, 2026-12-24: when the name and the total fit, no tap.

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

const arrival = addNights(houseToday(), 5);
let seq = 0;
const house = async (from = arrival) => {
  seq += 1;
  const host: any = await createMockHost(`payments-${seq}-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  await Host.updateOne({ _id: host._id }, { $set: { calendar: calendar._id } });
  const room: any = await new Room({ host: host._id, name: "King", price: 75, roomCode: "K1" }).save();
  const guest: any = await new Guest({ name: "Jane Roe", phone: "(408) 555-0101", host: host._id, numberOfGuests: 1, pricing: [{ room: room._id, price: 75 }] }).save();
  await dayResolvers.Mutation.bookDays(null, {
    calendar: calendar._id, date: `${from}T00:00:00`, guest: guest._id, isAirBnB: false, numberOfGuests: 1, room: room._id, duration: 2, reserved: true,
  } as any);
  user = { hostId: String(host._id), role: "host" };
  const key = (await request(app).post("/reminder-phone-host/key").send({ confirm: true })).body.key as string;
  return { host: String(host._id), calendar: calendar._id, room: String(room._id), guest: String(guest._id), key };
};
const text = (key: string, body: string, at = "2026-12-20 17:59") =>
  request(app).post("/reminder-phone/payment").query({ at }).set("Authorization", `Bearer ${key}`).set("Content-Type", "text/plain").send(body);
const next = (key: string) => request(app).post("/reminder-phone/next").set("Authorization", `Bearer ${key}`);
const list = () => request(app).get("/payment-host");
const held = async (calendar: any) =>
  (await Day.find({ calendar }).lean()).flatMap((d: any) => d.bookings).map((b: any) => b.reserved);

beforeEach(() => {
  resetPhoneMisses();
  setPhoneClock(() => new Date());
  user = null;
});
afterEach(() => setPushSender(null));

const PAID = 'BofA: Jane Roe sent you $150.00 for "TT HOUSE". STOP to end account texts';

const alertsFor = async (h: { host: string }) => {
  const alerts: any[] = [];
  setPushSender(async (_t, p) => alerts.push(JSON.parse(p)));
  await PushSubscription.create({ host: h.host, endpoint: `https://push.example/${seq}`, keys: { p256dh: "a", auth: "b" }, topics: ["payments"] });
  return alerts;
};

it("confirms itself when the name and the total fit, and texts the guest once", async () => {
  const h = await house();
  const alerts = await alertsFor(h);

  expect((await text(h.key, PAID)).body).toEqual({ saved: true, confirmed: true });
  expect(alerts).toHaveLength(1);
  expect(alerts[0]).toMatchObject({ title: "$150 from Jane Roe", body: "Confirmed: Jane Roe. The phone texts them now." });
  expect(await held(h.calendar)).toEqual([false, false]);
  expect((await list()).body.payments).toEqual([]);
  // The phone sending the same text again changes nothing.
  expect((await text(h.key, PAID)).body).toEqual({ saved: true, already: true });

  const sent = (await next(h.key)).body;
  expect(sent).toMatchObject({ due: true, phone: "+14085550101" });
  expect(sent.message).toContain("Hi Jane Roe,");
  expect(sent.message).toContain("I received your payment of $150");
  expect(sent.message).not.toContain("Still to pay");
  expect((await next(h.key)).body.due).toBe(false);
});

it("lets a few dollars short through, and says what is left", async () => {
  const h = await house();
  expect((await text(h.key, "BofA: Jane Roe sent you $145.00. STOP to end account texts")).body.confirmed).toBe(true);
  expect((await next(h.key)).body.message).toContain("Still to pay = $5");
  // $20 short is not a rounding: it waits for the host.
  const h2 = await house(addNights(arrival, 10)); // a second house cannot share the test date
  expect((await text(h2.key, "BofA: Jane Roe sent you $130.00. STOP to end account texts")).body).toEqual({ saved: true });
  expect(await held(h2.calendar)).toEqual([true, true]);
});

it("waits for the tap when only the amount fits", async () => {
  const h = await house();
  const alerts = await alertsFor(h);

  expect((await text(h.key, "BofA: Carla Diaz sent you $150.00. STOP to end account texts")).body).toEqual({ saved: true });
  expect(alerts[0]).toMatchObject({ title: "$150 from Carla Diaz", url: "/mag?open=payments" });
  // The text alone marks nothing paid.
  expect(await held(h.calendar)).toEqual([true, true]);
  expect((await next(h.key)).body.due).toBe(false);

  const { payments, guests } = (await list()).body;
  expect(payments[0].suggestion).toMatchObject({ guestId: h.guest, why: "amount", fit: "exact" });
  expect(guests[0].stays).toHaveLength(1);
  expect(guests[0].stays[0]).toMatchObject({ room: "King", start: arrival, nights: 2, owed: 150 });

  const tap = () => request(app).post(`/payment-host/${payments[0].id}/confirm`).send({ guestId: h.guest, stayIds: payments[0].suggestion.stayIds });
  const [a, b] = await Promise.all([tap(), tap()]);
  expect([a.status, b.status].sort()).toEqual([200, 409]); // a double tap confirms once
  expect(await held(h.calendar)).toEqual([false, false]);

  const sent = (await next(h.key)).body;
  expect(sent).toMatchObject({ due: true, phone: "+14085550101" });
  expect(sent.message).toContain("Hi Jane Roe,");
  expect(sent.message).toContain("I received your payment of $150");
  expect(sent.message).toContain("2 nights, King");
  expect(sent.message).toContain("the day before you arrive");
  expect(sent.message).not.toContain("Still to pay");
  expect((await next(h.key)).body.due).toBe(false);
});

it("counts the same text once, and stores nothing that is not a payment", async () => {
  const h = await house();
  await text(h.key, PAID);
  expect((await text(h.key, PAID)).body).toEqual({ saved: true, already: true });
  expect((await text(h.key, "BofA: Your verification code is 482910")).body.saved).toBe(false);
  expect(await Payment.countDocuments({ host: h.host })).toBe(1);
});

it("keeps a part payment and adds it to the next", async () => {
  const h = await house();
  await text(h.key, "BofA: Jane Roe sent you $50.00. STOP to end account texts", "1");
  const first = (await list()).body.payments[0];
  expect(first.suggestion.fit).toBe("short");
  expect((await request(app).post(`/payment-host/${first.id}/part`).send({ guestId: h.guest })).status).toBe(200);
  expect(await held(h.calendar)).toEqual([true, true]);

  // With the $50 kept, $100 more makes the total: it confirms itself.
  expect((await text(h.key, "BofA: Jane Roe sent you $100.00. STOP to end account texts", "2")).body.confirmed).toBe(true);
  expect((await list()).body.payments).toEqual([]);
  expect((await next(h.key)).body.message).toContain("I received your payment of $150");
});

it("can mark paid without texting, and remembers a payer with another name", async () => {
  const h = await house();
  await text(h.key, "BofA: Carla Diaz sent you $150.00. STOP to end account texts");
  const p = (await list()).body.payments[0];
  expect(p.suggestion.why).toBe("amount");
  await request(app).post(`/payment-host/${p.id}/confirm`).send({ guestId: h.guest, stayIds: p.suggestion.stayIds, textGuest: false });
  expect((await next(h.key)).body.due).toBe(false);

  const day: any = await Day.findOne({ calendar: h.calendar }).sort({ date: 1 }).lean();
  await dayResolvers.Mutation.setBookingReserved(null, { _id: String(day.bookings[0]._id), reserved: true });
  expect(keyOf(day.date)).toBe(arrival);
  await text(h.key, "BofA: CARLA DIAZ sent you $20.00. STOP to end account texts", "later");
  expect((await list()).body.payments[0].suggestion).toMatchObject({ guestId: h.guest, why: "remembered", fit: "short" });
});

it("refuses a wrong key, another house's payment, and TiBook's login", async () => {
  const h = await house();
  expect((await text(`ttr_${"x".repeat(43)}`, PAID)).status).toBe(401);
  await text(h.key, "BofA: Carla Diaz sent you $150.00. STOP to end account texts");
  const p = (await list()).body.payments[0];
  await house(addNights(arrival, 10)); // now signed in as somebody else
  expect((await list()).body.payments).toEqual([]);
  expect((await request(app).post(`/payment-host/${p.id}/dismiss`)).status).toBe(409);
  user = { hostId: h.host, role: "guest" };
  expect((await list()).status).toBe(403);
});

// Host, 2026-12-24: "he just pay for his request", and TiMag asked who he was.
it("says which request a payment is for, marks nothing paid, and finds the stay once it is on hold", async () => {
  const h = await house();
  const alerts = await alertsFor(h);
  const from = addNights(arrival, 4);
  const ask = (o: object) =>
    BookingRequest.create({ host: h.host, guestName: "Rostam", guestPhone: "(408) 555-0199", date: new Date(`${from}T00:00:00Z`), room: h.room, duration: 2, numberOfGuests: 1, status: "pending", ...o });
  await ask({});
  await ask({ status: "cancelled", duration: 3 });
  await ask({ duration: 0 }); // the wish list
  await ask({ guestName: "John Doe", guestPhone: "(408) 555-0198" });

  // $150 is also just what Jane owes: she must not be offered for it.
  expect((await text(h.key, 'BofA: Rostam Dinyari sent you $150.00 for "Mon". STOP to end account texts')).body).toEqual({ saved: true });
  expect(alerts[0].body).toContain("Rostam's request, King");
  const first = (await list()).body.payments[0];
  expect(first.suggestion).toBeNull();
  expect(first.known).toEqual([expect.objectContaining({ kind: "request", name: "Rostam", room: "King", start: from, nights: 2, total: 150 })]);
  expect(await held(h.calendar)).toEqual([true, true]);
  expect((await next(h.key)).body.due).toBe(false);

  const rostam: any = await new Guest({ name: "Rostam", phone: "(408) 555-0199", host: h.host, numberOfGuests: 1, pricing: [{ room: h.room, price: 75 }] }).save();
  await dayResolvers.Mutation.bookDays(null, {
    calendar: h.calendar, date: `${from}T00:00:00`, guest: rostam._id, isAirBnB: false, numberOfGuests: 1, room: h.room, duration: 2, reserved: true,
  } as any);
  const again = (await list()).body.payments[0];
  expect(again.suggestion).toMatchObject({ guestId: String(rostam._id), why: "first-name", fit: "exact" });
  expect(again.known).toEqual([]);
});

// The request in the host's own screenshot: six Mondays in Chill, $360 in all,
// accepted at 11:18, paid at 11:28.
it.each([true, false])("knows an accepted request of six stays by its name and total (on hold: %s)", async (reserved) => {
  const h = await house();
  const chill: any = await new Room({ host: h.host, name: "Chill", price: 70, roomCode: "C1" }).save();
  const rostam: any = await new Guest({ name: "Rostam", phone: "(408) 555-0199", host: h.host, numberOfGuests: 1, pricing: [{ room: chill._id, price: 60 }] }).save();
  const starts = [0, 14, 21, 28, 35, 42].map((n) => addNights(arrival, n));
  const book = (start: string, held: boolean) =>
    dayResolvers.Mutation.bookDays(null, {
      calendar: h.calendar, date: `${start}T00:00:00`, guest: rostam._id, isAirBnB: false, numberOfGuests: 1, room: chill._id, duration: 1, reserved: held,
    } as any);
  for (const start of starts) {
    await BookingRequest.create({ host: h.host, guestName: "Rostam", guestPhone: "4085550199", date: new Date(`${start}T00:00:00Z`), room: chill._id, duration: 1, numberOfGuests: 1, status: "confirmed" });
    await book(start, reserved);
  }
  // An older stay of his, not in this request, on hold too: $420 on hold, $360 paid.
  await book(addNights(arrival, 7), true);

  expect((await text(h.key, 'BofA: Rostam Dinyari sent you $360.00 for "Mon". STOP to end account texts')).body).toEqual({ saved: true });
  const { payments, guests } = (await list()).body;
  const p = payments[0];
  expect(p.suggestion).toMatchObject({ guestId: String(rostam._id), why: "request", fit: "exact" });
  const his = guests.find((g: any) => g.id === String(rostam._id));
  expect(his.stays.filter((s: any) => p.suggestion.stayIds.includes(s.id)).map((s: any) => s.start).sort()).toEqual(starts);
  expect((await next(h.key)).body.due).toBe(false); // nothing is texted before the tap

  expect((await request(app).post(`/payment-host/${p.id}/confirm`).send({ guestId: his.id, stayIds: p.suggestion.stayIds })).status).toBe(200);
  const sent = (await next(h.key)).body;
  expect(sent.phone).toBe("+14085550199");
  expect(sent.message).toContain("I received your payment of $360");
  expect(sent.message.match(/1 night, Chill/g)).toHaveLength(6);
  // The stay that was not in the request is still on hold, and so is Jane's.
  expect((await held(h.calendar)).filter(Boolean)).toHaveLength(3);

  // The same request is not offered for his next payment.
  await text(h.key, "BofA: Rostam Dinyari sent you $360.00. STOP to end account texts", "later");
  const later = (await list()).body.payments[0];
  expect(later.suggestion?.why).not.toBe("request");
});

it("says so when the payer's stay is already marked paid, even with another held the same night", async () => {
  const h = await house();
  const cute: any = await new Room({ host: h.host, name: "Cute", price: 60, roomCode: "C1" }).save();
  const rostam: any = await new Guest({ name: "Rostam", phone: "(408) 555-0199", host: h.host, numberOfGuests: 1, pricing: [{ room: cute._id, price: 60 }] }).save();
  await dayResolvers.Mutation.bookDays(null, {
    calendar: h.calendar, date: `${arrival}T00:00:00`, guest: rostam._id, isAirBnB: false, numberOfGuests: 1, room: cute._id, duration: 2, reserved: false,
  } as any);
  await text(h.key, "BofA: Rostam Dinyari sent you $120.00. STOP to end account texts");
  const p = (await list()).body.payments[0];
  expect(p.suggestion).toBeNull();
  expect(p.known).toEqual([expect.objectContaining({ kind: "paid", name: "Rostam", room: "Cute", start: arrival, nights: 2, total: 120 })]);
});
