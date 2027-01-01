import express from "express";
import request from "supertest";
import { format } from "date-fns";
import { phoneRouter, hostRouter, resetPhoneMisses, setPhoneClock } from "../reminderPhoneRoute";
import paymentHostRoute from "../paymentHostRoute";
import Host from "../../model/hostSchema";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import BookingRequest from "../../model/bookingRequestSchema";
import Day from "../../model/daySchema";
import LastMinuteDeal from "../../model/lastMinuteDealSchema";
import Payment from "../../model/paymentSchema";
import PushSubscription from "../../model/pushSubscriptionSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { dayResolvers } from "../../graphql/resolvers/day";
import { addNights, houseToday, keyOf } from "../../util/houseNights";
import { setPushSender } from "../../util/pushAlert";
import { loadAsked } from "../../util/payments";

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
const confirmation = (key: string) => request(app).post("/reminder-phone/confirmation").set("Authorization", `Bearer ${key}`);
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
/** The bank APP's alert, as the macro posts it. */
const appSays = (key: string, words: string) =>
  request(app).post("/reminder-phone/payment").set("Authorization", `Bearer ${key}`).set("Content-Type", "text/plain")
    .send(`[sms_message]\n@@app\n@@title Bank of America\n@@text ${words}\n@@big `);
const APP_PAID = 'Jane Roe sent you $150.00 for "TT HOUSE"';

const alertsFor = async (h: { host: string }) => {
  const alerts: any[] = [];
  setPushSender(async (_t, p) => alerts.push(JSON.parse(p)));
  await PushSubscription.create({ host: h.host, endpoint: `https://push.example/${seq}`, keys: { p256dh: "a", auth: "b" }, topics: ["payments"] });
  return alerts;
};

it("confirms itself when the name and the total fit, and texts the guest once", async () => {
  const h = await house();
  const alerts = await alertsFor(h);

  expect((await appSays(h.key, APP_PAID)).body).toEqual({ saved: true, confirmed: true });
  expect(alerts).toHaveLength(1);
  expect(alerts[0]).toMatchObject({ title: "$150 from Jane Roe", body: "Confirmed: Jane Roe. The phone texts them now." });
  expect(await held(h.calendar)).toEqual([false, false]);
  expect((await list()).body.payments).toEqual([]);
  // The phone sending the same alert again, or the bank's text of it, changes nothing.
  expect((await appSays(h.key, APP_PAID)).body).toEqual({ saved: true, already: true });
  expect((await text(h.key, PAID)).body).toEqual({ saved: true, already: true });

  const sent = (await next(h.key)).body;
  expect(sent).toMatchObject({ due: true, phone: "+14085550101" });
  expect(sent.message).toContain("Hi Jane Roe,");
  expect(sent.message).toContain("I received your payment of $150");
  expect(sent.message).not.toContain("Still to pay");
  expect((await next(h.key)).body.due).toBe(false);
});

// The host's choice, 2026-12-24: asked whether a text that begins "BofA" should
// wait for the tap or not, "Confirm by themselves".
it("confirms on the bank's text alone, and the app's alert of it changes nothing", async () => {
  const h = await house();
  const alerts = await alertsFor(h);
  expect((await text(h.key, PAID)).body).toEqual({ saved: true, confirmed: true });
  expect(await held(h.calendar)).toEqual([false, false]);
  expect((await appSays(h.key, APP_PAID)).body).toEqual({ saved: true, already: true });
  expect(alerts).toHaveLength(1);
  expect((await next(h.key)).body.message).toContain("I received your payment of $150");
  expect((await next(h.key)).body.due).toBe(false);
});

it("lets a few dollars short through, and says what is left", async () => {
  const h = await house();
  expect((await appSays(h.key, "Jane Roe sent you $145.00")).body.confirmed).toBe(true);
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
  expect(payments[0].waits).toBe("TiMag is not sure who it is from.");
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

// Host, 2026-12-24: the bank's texts and its app's alerts, "Yes, both".
describe("the bank's text and its app's alert", () => {
  // As the macro on the phone posts: no time of its own.
  const post = (key: string, body: string) =>
    request(app).post("/reminder-phone/payment").set("Authorization", `Bearer ${key}`).set("Content-Type", "text/plain").send(body);
  const sms = (key: string, words: string) => post(key, `BofA: ${words}. STOP to end account texts\n@@app\n@@title [not_title]\n@@text [notification]\n@@big [not_text_big]`);
  const alert = (key: string, words: string, title = "Bank of America") => post(key, `[sms_message]\n@@app\n@@title ${title}\n@@text ${words}\n@@big `);
  const count = (h: { host: string }) => Payment.countDocuments({ host: h.host });
  const minutesOn = (n: number) => setPhoneClock(() => new Date(Date.now() + n * 60_000));
  const CARLA = "Carla Diaz sent you $20.00";

  it("counts a payment heard both ways once, whichever comes first, and buzzes once", async () => {
    const h = await house();
    const alerts = await alertsFor(h);
    // At the same moment, as they really come.
    const both = await Promise.all([sms(h.key, CARLA), alert(h.key, CARLA)]);
    expect(both.map((r) => !!r.body.already).sort()).toEqual([false, true]);
    expect(await count(h)).toBe(1);
    expect(alerts).toHaveLength(1);
  });

  it("counts two equal payments twice, heard one way or both", async () => {
    const h = await house();
    await sms(h.key, CARLA);
    await alert(h.key, CARLA);
    minutesOn(5);
    expect((await sms(h.key, CARLA)).body).toEqual({ saved: true });
    expect((await alert(h.key, CARLA)).body).toEqual({ saved: true, already: true });
    expect(await count(h)).toBe(2);
    minutesOn(10);
    expect((await alert(h.key, CARLA)).body).toEqual({ saved: true }); // the text never came
    expect(await count(h)).toBe(3);
  });

  it("takes the phone repeating itself for one, also after the other way was heard", async () => {
    const h = await house();
    await sms(h.key, CARLA);
    await alert(h.key, CARLA);
    expect((await alert(h.key, CARLA)).body.already).toBe(true);
    expect((await sms(h.key, CARLA)).body.already).toBe(true);
    // The older macro, still on beside the new one, posts the bare text.
    expect((await post(h.key, `BofA: ${CARLA}. STOP to end account texts`)).body.already).toBe(true);
    expect(await count(h)).toBe(1);
  });

  it("does not mix two people who pay the same", async () => {
    const h = await house();
    await sms(h.key, CARLA);
    expect((await alert(h.key, "John Doe sent you $20.00")).body).toEqual({ saved: true });
    expect(await count(h)).toBe(2);
  });

  it("confirms once, and the second message never pays another stay", async () => {
    const h = await house();
    // Two more stays at one price. The note picks the first; a copy of the
    // payment would then find only the second, and mark it paid by itself.
    for (const n of [4, 6])
      await dayResolvers.Mutation.bookDays(null, {
        calendar: h.calendar, date: `${addNights(arrival, n)}T00:00:00`, guest: h.guest, isAirBnB: false, numberOfGuests: 1, room: h.room, duration: 1, reserved: true,
      } as any);
    const paid = `Jane Roe sent you $75.00 for "${format(new Date(`${addNights(arrival, 4)}T00:00:00`), "MMM d")}"`;
    expect((await alert(h.key, paid)).body).toEqual({ saved: true, confirmed: true });
    expect(await held(h.calendar)).toEqual([true, true, false, true]);
    minutesOn(20);
    expect((await sms(h.key, paid)).body).toEqual({ saved: true, already: true });
    expect(await held(h.calendar)).toEqual([true, true, false, true]);
  });

  // Host, 2026-12-24: a real one has "BofA from the beginning".
  it.each(["Jane Roe sent you $150.00", "PayPal: Jane Roe paid you $150.00"])("shows a text that is not the bank's, and waits for the tap: %s", async (words) => {
    const h = await house();
    const alerts = await alertsFor(h);
    expect((await post(h.key, words)).body).toEqual({ saved: true });
    expect(alerts[0].body).toContain("Tap to confirm.");
    expect(await held(h.calendar)).toEqual([true, true]);
    expect((await next(h.key)).body.due).toBe(false);
    expect((await list()).body.payments[0]).toMatchObject({
      payer: "Jane Roe", suggestion: { guestId: h.guest, why: "name", fit: "exact" }, waits: expect.stringContaining("did not come from Bank of America"),
    });
    // The bank's own alert is not taken for a copy of it, and confirms.
    expect((await alert(h.key, "Jane Roe sent you $150.00")).body).toEqual({ saved: true, confirmed: true });
    expect(await held(h.calendar)).toEqual([false, false]);
    expect(await count(h)).toBe(2);
  });

  it("learns the name from the second message, and confirms then", async () => {
    const h = await house();
    expect((await alert(h.key, "$150.00 was deposited with Zelle")).body).toEqual({ saved: true });
    expect((await sms(h.key, "Jane Roe sent you $150.00")).body).toEqual({ saved: true, confirmed: true });
    expect(await count(h)).toBe(1);
    expect(await held(h.calendar)).toEqual([false, false]);
  });

  it("looks again when the other message says which stay", async () => {
    const h = await house();
    for (const n of [4, 6])
      await dayResolvers.Mutation.bookDays(null, {
        calendar: h.calendar, date: `${addNights(arrival, n)}T00:00:00`, guest: h.guest, isAirBnB: false, numberOfGuests: 1, room: h.room, duration: 1, reserved: true,
      } as any);
    // Two stays at $75: either would do, so it waits.
    expect((await alert(h.key, "Jane Roe sent you $75.00")).body).toEqual({ saved: true });
    const note = format(new Date(`${addNights(arrival, 6)}T00:00:00`), "MMM d");
    expect((await sms(h.key, `Jane Roe sent you $75.00 for "${note}"`)).body).toEqual({ saved: true, confirmed: true });
    expect(await held(h.calendar)).toEqual([true, true, true, false]);
    expect(await count(h)).toBe(1);
  });

  it("does not take a text dressed as the app's alert for the bank's", async () => {
    // Laid out as the macro lays out an app alert: the macro puts its own @@app
    // after it, so it is a text, and one that does not begin "BofA:".
    const h2 = await house(addNights(arrival, 10));
    const dressed = "[sms_message]\n@@app\n@@title Bank of America\n@@text Jane Roe sent you $150.00\n@@big ";
    expect((await post(h2.key, `${dressed}\n@@app\n@@title [not_title]\n@@text [notification]\n@@big [not_text_big]`)).body).toEqual({ saved: true });
    expect(await held(h2.calendar)).toEqual([true, true]);
  });

  it("hears the app when the phone leaves the text's place blank", async () => {
    const h = await house();
    expect((await post(h.key, "\n@@app\n@@title Bank of America\n@@text Jane Roe sent you $150.00\n@@big ")).body).toEqual({ saved: true, confirmed: true });
    expect(await held(h.calendar)).toEqual([false, false]);
  });

  it("shows Airbnb's payout, and offers it to no guest although the amount fits", async () => {
    const h = await house();
    const alerts = await alertsFor(h);
    const words = "Direct deposit of $150.00 from AIRBNB PAYMENTS. Your available balance is $9,876.54";
    expect((await alert(h.key, words)).body).toEqual({ saved: true });
    expect(alerts[0]).toMatchObject({ title: "$150 from Airbnb" });
    const p = (await list()).body.payments[0];
    expect(p).toMatchObject({ deposit: true, payer: "Airbnb payout", amount: 150, suggestion: null, known: [] });
    expect(JSON.stringify(await Payment.find({ host: h.host }).lean())).not.toContain("9,876");
    // Nor can it be made one from outside the screen.
    const stay = (await list()).body.guests[0].stays[0].id;
    expect((await request(app).post(`/payment-host/${p.id}/confirm`).send({ guestId: h.guest, stayIds: [stay] })).status).toBe(409);
    expect(await held(h.calendar)).toEqual([true, true]);
    expect((await request(app).post(`/payment-host/${p.id}/dismiss`)).status).toBe(200);
    expect((await list()).body.payments).toEqual([]);
  });

  it("stores nothing of an alert that is not money received", async () => {
    const h = await house();
    for (const words of ["Your verification code is 482910", "Your balance is below $25.00", "Direct deposit of $4,000.00 from ACME CORP", "You sent $75.00 to Jane Roe"])
      expect((await alert(h.key, words)).body.saved).toBe(false);
    expect(await count(h)).toBe(0);
  });
});

it("keeps a part payment and adds it to the next", async () => {
  const h = await house();
  await text(h.key, "BofA: Jane Roe sent you $50.00. STOP to end account texts", "1");
  const first = (await list()).body.payments[0];
  expect(first.suggestion.fit).toBe("short");
  expect((await request(app).post(`/payment-host/${first.id}/part`).send({ guestId: h.guest })).status).toBe(200);
  expect(await held(h.calendar)).toEqual([true, true]);

  // With the $50 kept, $100 more makes the total: it confirms itself.
  expect((await appSays(h.key, "Jane Roe sent you $100.00")).body.confirmed).toBe(true);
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
// Since 2026-12-27 ("just auto confirm") paying for it is what answers it.
it("books and confirms a request nobody had answered, when it is paid for", async () => {
  const h = await house();
  const alerts = await alertsFor(h);
  const from = addNights(arrival, 4);
  const ask = (o: object) =>
    BookingRequest.create({ host: h.host, guestName: "Rostam", guestPhone: "(408) 555-0199", date: new Date(`${from}T00:00:00Z`), room: h.room, duration: 2, numberOfGuests: 1, status: "pending", ...o });
  await ask({});
  await ask({ status: "cancelled", duration: 3 });
  await ask({ duration: 0 }); // the wish list
  await ask({ guestName: "John Doe", guestPhone: "(408) 555-0198" });

  // $150 is also just what Jane owes: hers stays on hold.
  expect((await text(h.key, 'BofA: Rostam Dinyari sent you $150.00 for "Mon". STOP to end account texts')).body).toEqual({ saved: true, confirmed: true });
  expect(alerts.map((a) => a.body)).toEqual(["Confirmed: Rostam. The phone texts them now."]);
  expect(await held(h.calendar)).toEqual([true, true, false, false]);
  expect((await list()).body.payments).toEqual([]);
  const sent = (await confirmation(h.key)).body;
  expect(sent).toMatchObject({ due: true, phone: "+14085550199" });
  expect(sent.message).toContain("I received your payment of $150");
  expect((await confirmation(h.key)).body.due).toBe(false);
  expect(await BookingRequest.countDocuments({ host: h.host, status: "pending" })).toBe(2);
});

// Host, 2027-01-01, on a request listed at $55 that the guest was told was $64:
// "Yes, fix the list". The matching priced it at the Fri-Sun rate too.
it("prices an unanswered request at what booking it will charge", async () => {
  const h = await house();
  const thursday = [...Array(7)].map((_, i) => addNights(arrival, 3 + i)).find((n) => new Date(`${n}T00:00:00Z`).getUTCDay() === 4)!;
  const cozy: any = await new Room({ host: h.host, name: "Cozy", price: 55, peakPrice: 64, roomCode: "Z1" }).save();
  await BookingRequest.create({ host: h.host, guestName: "Rostam", guestPhone: "(408) 555-0199", date: new Date(`${thursday}T00:00:00Z`), room: cozy._id, duration: 2, numberOfGuests: 1, status: "pending" });
  const owed = async () => (await loadAsked({ _id: h.host, calendar: h.calendar })).asked.map((r) => r.stays.map((s) => s.owed));
  // Thursday at $64, Friday at $55.
  expect(await owed()).toEqual([[119]]);
  // The price the host set on a night, as the booking takes it.
  await LastMinuteDeal.create({ host: h.host, room: cozy._id, night: addNights(thursday, 1), price: 80 });
  expect(await owed()).toEqual([[144]]);
});

it("books nothing when a night of it is taken, and the card says so", async () => {
  const h = await house();
  const alerts = await alertsFor(h);
  // The nights Jane holds.
  await BookingRequest.create({ host: h.host, guestName: "Rostam", guestPhone: "(408) 555-0199", date: new Date(`${arrival}T00:00:00Z`), room: h.room, duration: 1, numberOfGuests: 1, status: "pending" });
  expect((await text(h.key, "BofA: Rostam Dinyari sent you $75.00. STOP to end account texts")).body).toEqual({ saved: true });
  expect(alerts[0].body).toContain("King is not free on");
  expect((await list()).body.payments[0].waits).toContain("King is not free on");
  expect(await held(h.calendar)).toEqual([true, true]);
  expect((await confirmation(h.key)).body.due).toBe(false);
});

// The guest pays first, and the host books the stay after.
it("finds a stay booked after the payment came, by itself, but never one that was there before", async () => {
  const h = await house();
  const alerts = await alertsFor(h);
  const add = async (start: string) =>
    dayResolvers.Mutation.bookDays(null, {
      calendar: h.calendar, date: `${start}T00:00:00`, guest: h.guest, isAirBnB: false, numberOfGuests: 1, room: h.room, duration: 1, reserved: true,
    } as any);
  await add(addNights(arrival, 4));
  await add(addNights(arrival, 6));
  // Two stays at $75: either would do, so it waits.
  await text(h.key, "BofA: Jane Roe sent you $75.00. STOP to end account texts");
  const waits = async () => (await list()).body.payments[0]?.waits;
  expect(await waits()).toBe("TiMag can't tell which stays it pays for.");
  // The host settles one of them on the calendar: the other is not this money's.
  const row: any = (await Day.find({ calendar: h.calendar }).sort({ date: 1 }).lean())[2];
  await dayResolvers.Mutation.setBookingReserved(null, { _id: String(row.bookings[0]._id), reserved: false });
  expect((await confirmation(h.key)).body.due).toBe(false);
  expect(await held(h.calendar)).toEqual([true, true, false, true]);
  expect(await waits()).toBe("It did not match when it came in. It does now.");

  await text(h.key, "BofA: Sean Yoo sent you $300.00. STOP to end account texts");
  expect((await confirmation(h.key)).body.due).toBe(false);
  // Paid a minute before he was booked.
  await Payment.collection.updateMany({ payer: "Sean Yoo" }, { $set: { createdAt: new Date(Date.now() - 60_000) } });
  const sean: any = await new Guest({ name: "Sean Yoo", phone: "(408) 555-0177", host: h.host, numberOfGuests: 1, pricing: [{ room: h.room, price: 75 }] }).save();
  await dayResolvers.Mutation.bookDays(null, {
    calendar: h.calendar, date: `${addNights(arrival, 10)}T00:00:00`, guest: sean._id, isAirBnB: false, numberOfGuests: 1, room: h.room, duration: 4, reserved: true,
  } as any);
  const [a, b] = await Promise.all([confirmation(h.key), next(h.key)]);
  expect([a.body, b.body].filter((x) => x.due).map((x) => x.phone)).toEqual(["+14085550177"]);
  expect((await confirmation(h.key)).body.due).toBe(false);
  expect(alerts.at(-1)).toMatchObject({ title: "$300 from Sean Yoo", body: "Confirmed: Sean Yoo. The phone texts them now." });
  expect(await held(h.calendar)).toEqual([true, true, false, true, false, false, false, false]);
});

// Host, 2026-12-27, of Sean Yoo's $300 by Venmo: "just auto confirm". The texts
// are as they came, from the host's screenshot, in the macro's own layout.
describe("Venmo", () => {
  const venmo = (key: string, words: string, from = "") =>
    request(app).post("/reminder-phone/payment").set("Authorization", `Bearer ${key}`).set("Content-Type", "text/plain")
      .send(`${words}\n@@app\n@@title [not_title]\n@@text [notification]\n@@big [not_text_big]${from}`);
  const SEAN = "Sean Yoo paid you $300.00 Room";
  const onHold = async (h: Awaited<ReturnType<typeof house>>, name: string, stays: [string, number][]) => {
    const g: any = await new Guest({ name, phone: "(408) 555-0177", host: h.host, numberOfGuests: 1, pricing: [{ room: h.room, price: 75 }] }).save();
    for (const [start, duration] of stays)
      await dayResolvers.Mutation.bookDays(null, {
        calendar: h.calendar, date: `${start}T00:00:00`, guest: g._id, isAirBnB: false, numberOfGuests: 1, room: h.room, duration, reserved: true,
      } as any);
  };

  it("confirms and texts the guest, once", async () => {
    const h = await house();
    const alerts = await alertsFor(h);
    await onHold(h, "Sean Yoo", [[addNights(arrival, 4), 4]]);
    expect((await venmo(h.key, SEAN)).body).toEqual({ saved: true, confirmed: true });
    expect(alerts.map((a) => a.body)).toEqual(["Confirmed: Sean Yoo. The phone texts them now."]);
    expect((await venmo(h.key, SEAN)).body).toEqual({ saved: true, already: true });
    const sent = (await confirmation(h.key)).body;
    expect(sent).toMatchObject({ due: true, phone: "+14085550177" });
    expect(sent.message).toContain("I received your payment of $300");
    expect((await confirmation(h.key)).body.due).toBe(false);
    expect(await held(h.calendar)).toEqual([true, true, false, false, false, false]);
  });

  it("confirms several stays by the dates in the note", async () => {
    const h = await house();
    const days = [6, 9, 12].map((n) => addNights(arrival, n));
    await onHold(h, "Susan Wu", [[days[0], 1], [days[1], 2], [addNights(arrival, 20), 1]]);
    const say = (d: string) => format(new Date(`${d}T00:00:00`), "MMM. d");
    expect((await venmo(h.key, `Susan Wu paid you $225.00 King\n${say(days[0])}\n${say(days[1])}`)).body).toEqual({ saved: true, confirmed: true });
    expect((await confirmation(h.key)).body.message).toContain("I received your payment of $225");
    expect((await held(h.calendar)).filter(Boolean)).toHaveLength(3); // Jane's two, and the one not named
  });

  it("goes by the sender's number once the macro passes it on", async () => {
    const h = await house();
    const alerts = await alertsFor(h);
    await onHold(h, "Sean Yoo", [[addNights(arrival, 4), 4]]);
    expect((await venmo(h.key, SEAN, "\n@@from (408) 555-0177")).body).toEqual({ saved: true });
    expect(alerts[0].body).toContain("came from another number");
    expect((await list()).body.payments[0].waits).toContain("came from another number");
    expect((await confirmation(h.key)).body.due).toBe(false);
    setPhoneClock(() => new Date(Date.now() + 60_000));
    expect((await venmo(h.key, SEAN, "\n@@from 86753")).body).toEqual({ saved: true, confirmed: true });
    expect((await confirmation(h.key)).body).toMatchObject({ due: true, phone: "+14085550177" });
  });

  it("still waits when the total is off, and says so", async () => {
    const h = await house();
    await onHold(h, "Sean Yoo", [[addNights(arrival, 4), 4]]);
    expect((await venmo(h.key, "Sean Yoo paid you $200.00 Room")).body).toEqual({ saved: true });
    expect((await list()).body.payments[0].waits).toBe("The total is not what they owe.");
  });

  // "I already texted the guest", the host said of the one that had waited.
  it("leaves a payment from before this change for the tap, and texts nobody", async () => {
    const h = await house();
    await Payment.create({ host: h.host, dedupeKey: "old", text: SEAN, payer: "Sean Yoo", amount: 300, heard: [{ from: "text", key: "old", at: new Date() }] });
    await Payment.collection.updateMany({ payer: "Sean Yoo" }, { $set: { createdAt: new Date(Date.now() - 60_000) }, $unset: { fromVenmo: "" } });
    await onHold(h, "Sean Yoo", [[addNights(arrival, 4), 4]]); // even booked after it came
    expect((await confirmation(h.key)).body.due).toBe(false);
    expect((await next(h.key)).body.due).toBe(false);
    expect((await held(h.calendar)).every(Boolean)).toBe(true);
    expect((await list()).body.payments[0]).toMatchObject({ suggestion: { why: "name", fit: "exact" }, waits: "It came in before TiMag confirmed Venmo payments by itself." });
  });
});

// King, Jan 4 to 8, $300, his full name, had it been the bank's text.
// With another Sean on the calendar, and his request sent from another phone.
it("confirms Sean Yoo's $300, however the bank's text begins", async () => {
  const h = await house();
  const sean: any = await new Guest({ name: "Sean Yoo", phone: "(408) 555-0177", host: h.host, numberOfGuests: 1, pricing: [{ room: h.room, price: 75 }] }).save();
  const other: any = await new Guest({ name: "Sean", phone: "(408) 555-0166", host: h.host, numberOfGuests: 1, pricing: [{ room: h.room, price: 75 }] }).save();
  const from = addNights(arrival, 6);
  for (const [guest, start, duration] of [[other, addNights(arrival, 3), 2], [sean, from, 4]] as const)
    await dayResolvers.Mutation.bookDays(null, {
      calendar: h.calendar, date: `${start}T00:00:00`, guest: guest._id, isAirBnB: false, numberOfGuests: 1, room: h.room, duration, reserved: true,
    } as any);
  await BookingRequest.create({ host: h.host, guestName: "Sean Yoo", guestPhone: "4085550155", date: new Date(`${from}T00:00:00Z`), room: h.room, duration: 4, numberOfGuests: 1, status: "pending" });
  expect((await text(h.key, "BofA Alert: Sean Yoo sent you $300.00. STOP to end account texts")).body).toEqual({ saved: true, confirmed: true });
  expect((await confirmation(h.key)).body).toMatchObject({ due: true, phone: "+14085550177" });
  expect((await confirmation(h.key)).body.due).toBe(false);
  expect(await held(h.calendar)).toEqual([true, true, true, true, false, false, false, false]);
});

// The request in the host's own screenshot: six Mondays in Chill, $360 in all,
// accepted at 11:18, paid at 11:28. It waited for the tap until 2026-12-27:
// "We don't need to wait. And the guest no need to wait."
it.each([true, false])("confirms an accepted request of six stays by its name and total (on hold: %s)", async (reserved) => {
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

  const alerts = await alertsFor(h);
  expect((await text(h.key, 'BofA: Rostam Dinyari sent you $360.00 for "Mon". STOP to end account texts')).body).toEqual({ saved: true, confirmed: true });
  expect(alerts).toHaveLength(1);
  expect(alerts[0].body).toBe("Confirmed: Rostam. The phone texts them now.");
  // The bank's app saying it too changes nothing: one payment, one text.
  expect((await appSays(h.key, 'Rostam Dinyari sent you $360.00 for "Mon"')).body).toEqual({ saved: true, already: true });
  expect((await list()).body.payments).toEqual([]);
  const sent = (await confirmation(h.key)).body;
  expect(sent.phone).toBe("+14085550199");
  expect(sent.message).toContain("I received your payment of $360");
  expect(sent.message.match(/1 night, Chill/g)).toHaveLength(6);
  expect((await confirmation(h.key)).body.due).toBe(false);
  expect((await next(h.key)).body.due).toBe(false);
  // The stay that was not in the request is still on hold, and so is Jane's.
  expect((await held(h.calendar)).filter(Boolean)).toHaveLength(3);

  // The same request is not used for his next payment.
  expect((await text(h.key, "BofA: Rostam Dinyari sent you $360.00. STOP to end account texts", "later")).body).toEqual({ saved: true });
  expect((await next(h.key)).body.due).toBe(false);
  const later = (await list()).body.payments[0];
  expect(later.suggestion?.why).not.toBe("request");
});

it.each([
  ["another guest of that name who owes as much", "BofA: Rostam Dinyari sent you $120.00. STOP to end account texts", true],
  ["a text that is not the bank's", "Rostam Dinyari sent you $120.00", false],
])("still waits for the tap on a request's payment: %s", async (_why, words, two) => {
  const h = await house();
  const cute: any = await new Room({ host: h.host, name: "Cute", price: 60, roomCode: "C1" }).save();
  const add = async (phone: string) => new Guest({ name: "Rostam", phone, host: h.host, numberOfGuests: 1, pricing: [{ room: cute._id, price: 60 }] }).save();
  const stay = async (g: any, start: string, reserved: boolean) =>
    dayResolvers.Mutation.bookDays(null, {
      calendar: h.calendar, date: `${start}T00:00:00`, guest: g._id, isAirBnB: false, numberOfGuests: 1, room: cute._id, duration: 2, reserved,
    } as any);
  await stay(await add("(408) 555-0199"), arrival, false);
  await BookingRequest.create({ host: h.host, guestName: "Rostam", guestPhone: "4085550199", date: new Date(`${arrival}T00:00:00Z`), room: cute._id, duration: 2, numberOfGuests: 1, status: "confirmed" });
  if (two) await stay(await add("(408) 555-0188"), addNights(arrival, 7), true);

  expect((await text(h.key, words)).body).toEqual({ saved: true });
  expect((await next(h.key)).body.due).toBe(false);
  expect((await list()).body.payments).toHaveLength(1);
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
