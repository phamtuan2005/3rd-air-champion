import express from "express";
import request from "supertest";
import { format } from "date-fns";
import { phoneRouter, hostRouter, resetPhoneMisses } from "../reminderPhoneRoute";
import airbnbAlertHostRoute from "../airbnbAlertHostRoute";
import dayRoute from "../dayRoute";
import AirbnbText from "../../model/airbnbTextSchema";
import Host from "../../model/hostSchema";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import Day from "../../model/daySchema";
import PushSubscription from "../../model/pushSubscriptionSchema";
import CancelledStay from "../../model/cancelledStaySchema";
import Charge from "../../model/chargeSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { dayResolvers } from "../../graphql/resolvers/day";
import { addNights, houseToday, keyOf, localDate } from "../../util/houseNights";
import { SETTLE_MS, checkAirbnbAlerts } from "../../util/airbnbAlerts";
import { setTextSyncRunner } from "../../util/airbnbTextSync";
import { setPushSender } from "../../util/pushAlert";

// Host, 2026-12-24: every AirBnB alert comes to TiMag, TiMag checks what is
// going on, and a new booking goes on the calendar, once, whichever of the
// app, the text and AirBnB's calendar tells it first.

let user: any = null;
const app = express();
app.use(express.json());
app.use("/reminder-phone", phoneRouter);
app.use((req: any, _res, next) => {
  if (user) req.user = user;
  next();
});
app.use("/reminder-phone-host", hostRouter);
app.use("/airbnb-alert-host", airbnbAlertHostRoute);
app.use("/day", dayRoute);

const arrival = addNights(houseToday(), 5);
const words = (key: string) => format(localDate(key), "MMM d");
const span = (nights: number, from = arrival) => `${words(from)} – ${words(addNights(from, nights))}`;

let seq = 0;
let alerts: any[] = [];
const house = async () => {
  seq += 1;
  const host: any = await createMockHost(`airbnb-alerts-${seq}-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  const rooms: Record<string, string> = {};
  for (const name of ["King", "Queen", "Cute", "Chill", "Cozy"])
    rooms[name] = String((await new Room({ host: host._id, name, price: 75, roomCode: name }).save())._id);
  const airbnb: any = await new Guest({ name: "AirBnB", phone: "4085550100", host: host._id }).save();
  const jane: any = await new Guest({ name: "Jane Roe", phone: "4085550101", host: host._id }).save();
  await Host.updateOne({ _id: host._id }, { $set: { calendar: calendar._id, airbnbGuestId: airbnb._id } });
  user = { hostId: String(host._id), role: "host" };
  const key = (await request(app).post("/reminder-phone-host/key").send({ confirm: true })).body.key as string;
  await PushSubscription.create({ host: host._id, endpoint: `https://push.example/a${seq}`, keys: { p256dh: "a", auth: "b" }, topics: ["airbnb"] });
  return { id: String(host._id), calendar: calendar._id, rooms, airbnb: String(airbnb._id), jane: String(jane._id), key };
};
type House = Awaited<ReturnType<typeof house>>;

const send = async (h: House, body: string) => {
  const res = await request(app)
    .post("/reminder-phone/airbnb").query(body.startsWith("Airbnb app") ? { from: "app" } : {}).set("Authorization", `Bearer ${h.key}`).set("Content-Type", "text/plain").send(body);
  return res.body;
};
const fromApp = (title: string, text: string) => `Airbnb app\n@@title ${title}\n@@text ${text}\n@@big \n@@lines \n@@sub `;
/** What runs after a sync: `later` once AirBnB's calendar has had its ten minutes. */
const check = async (h: House, later = false) =>
  checkAirbnbAlerts(await Host.findById(h.id).lean(), true, new Date(Date.now() + (later ? SETTLE_MS + 1000 : 0)));
const list = async () => (await request(app).get("/airbnb-alert-host")).body;
const nights = async (h: House) =>
  (await Day.find({ calendar: h.calendar }).sort({ date: 1 }).lean()).flatMap((d: any) =>
    d.bookings.map((b: any) => ({ night: keyOf(d.date), room: String(b.room), alias: b.alias, guests: b.numberOfGuests, feed: !!b.description })),
  );
const feed = (code: string) => `Reservation URL: https://www.airbnb.com/hosting/reservations/details/${code}\nPhone Number (Last 4 Digits): 2275`;
/** The same stay arriving in AirBnB's calendar, as the sync writes it. */
const sync = (h: House, room: string, duration: number, code = "HMLATE1234", from = arrival) =>
  dayResolvers.Mutation.bookAirBnB(null, {
    calendar: String(h.calendar), date: from, guest: h.airbnb, room: h.rooms[room], description: feed(code), duration,
  } as any);
const direct = (h: House, room: string) =>
  dayResolvers.Mutation.bookDays(null, {
    calendar: h.calendar, date: `${arrival}T00:00:00`, guest: h.jane, isAirBnB: false, numberOfGuests: 1, room: h.rooms[room], duration: 1, reserved: true,
  } as any);

beforeEach(() => {
  resetPhoneMisses();
  user = null;
  alerts = [];
  setPushSender(async (_t, p) => alerts.push(JSON.parse(p)));
  // The sync itself is tested elsewhere; here each check is run by hand.
  setTextSyncRunner(async () => undefined);
});
afterEach(() => {
  setPushSender(null);
  setTextSyncRunner(null);
});

const last = () => alerts[alerts.length - 1];
/** A look a day later, by when AirBnB's calendar has what it will ever have. */
const dayLater = async (h: House, synced = true) =>
  checkAirbnbAlerts(await Host.findById(h.id).lean(), synced, new Date(Date.now() + 25 * 60 * 60 * 1000));
const freeNight = (id: string) => request(app).post(`/airbnb-alert-host/${id}/free`);

const BOOKED = () => fromApp("Reservation confirmed!", `Sam's group of 2 arrives ${span(2)} • Balcony + private bath • Smart toilet`);
const TEXT = () => `Airbnb: Reservation confirmed. Sam arrives ${span(2)} at Balcony + private bath.`;
const MESSAGE = (listing = "Opens to the yard") => fromApp(`${span(1)} • ${listing} • Smart toilet • Best …: Sam`, "Just staying for a day");

describe("an alert that a booking is confirmed", () => {
  it("puts it on the calendar and tells the host", async () => {
    const h = await house();
    // Before any sync: the night must not stay open on TiBook until one runs.
    expect(await send(h, BOOKED())).toEqual({ saved: true, syncing: true });
    expect(await nights(h)).toEqual([
      { night: arrival, room: h.rooms.Queen, alias: "Sam", guests: 2, feed: false },
      { night: addNights(arrival, 1), room: h.rooms.Queen, alias: "Sam", guests: 2, feed: false },
    ]);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].title).toContain("Sam booked Queen");
    expect((await list()).alerts[0]).toMatchObject({ state: "checking", kind: "booked", canAdd: false, canFree: true });
    await check(h);
    await check(h, true);
    expect(await nights(h)).toHaveLength(2);
    expect(alerts).toHaveLength(1);
  });

  it("adds it once when the text comes too, and the same alert again", async () => {
    const h = await house();
    await send(h, BOOKED());
    await send(h, TEXT());
    await send(h, BOOKED());
    expect(await AirbnbText.countDocuments({ host: h.id })).toBe(2);
    await check(h);
    await check(h, true);
    expect(await nights(h)).toHaveLength(2);
  });

  it("becomes AirBnB's own stay when its calendar lists it, never a second one", async () => {
    const h = await house();
    await send(h, BOOKED());
    await check(h);
    await sync(h, "Queen", 2);
    expect(await nights(h)).toEqual([
      { night: arrival, room: h.rooms.Queen, alias: "Sam", guests: 2, feed: true },
      { night: addNights(arrival, 1), room: h.rooms.Queen, alias: "Sam", guests: 2, feed: true },
    ]);
    await sync(h, "Queen", 2);
    expect(await nights(h)).toHaveLength(2);
  });

  it("takes AirBnB's dates when the guest has added a night since", async () => {
    const h = await house();
    await send(h, BOOKED());
    await check(h);
    await sync(h, "Queen", 3);
    const all = await nights(h);
    expect(all).toHaveLength(3);
    expect(all.every((n) => n.feed && n.alias === "Sam")).toBe(true);
  });

  it("names the stay AirBnB's calendar brought first, and adds nothing", async () => {
    const h = await house();
    await sync(h, "Queen", 2);
    await send(h, BOOKED());
    await check(h);
    expect((await nights(h)).map((n) => [n.alias, n.guests, n.feed])).toEqual([["Sam", 2, true], ["Sam", 2, true]]);
  });

  it("never writes over a name the host typed", async () => {
    const h = await house();
    await sync(h, "Queen", 2);
    await Day.updateMany({ calendar: h.calendar }, { $set: { "bookings.$[].alias": "Samuel" } });
    await send(h, BOOKED());
    await check(h);
    expect((await nights(h)).every((n) => n.alias === "Samuel")).toBe(true);
  });

  it("does not put it over a guest who has the room, and says so", async () => {
    const h = await house();
    await direct(h, "Queen");
    await send(h, BOOKED());
    await check(h);
    expect(await nights(h)).toHaveLength(1);
    expect((await list()).alerts[0]).toMatchObject({ state: "open", canAdd: false });
    expect(alerts[0].body).toContain("Jane Roe");
  });

  it("warns when AirBnB's calendar has already double-booked the room", async () => {
    const h = await house();
    await direct(h, "Queen");
    await sync(h, "Queen", 2);
    await send(h, BOOKED());
    await check(h);
    expect(alerts[0].title).toContain("Queen is booked twice");
  });

  it("asks for the nights it was not told, and never guesses them", async () => {
    const h = await house();
    await send(h, fromApp("New reservation confirmed!", `Sam arrives ${words(arrival)} at Gorgeous room.`));
    await check(h);
    expect(await nights(h)).toEqual([]);
    expect((await list()).alerts[0]).toMatchObject({ state: "checking", canAdd: true });
    await check(h, true);
    const [a] = (await list()).alerts;
    expect(a).toMatchObject({ state: "open", canAdd: true, room: h.rooms.King, startDate: arrival, nights: 0 });
    expect(a.detail).toContain("how many nights");
  });

  it("never enters a stay from a text alone, which anyone can send", async () => {
    const h = await house();
    await send(h, TEXT());
    expect(alerts[0].body).toContain("came as a text");
    await check(h, true);
    expect(await nights(h)).toEqual([]);
    expect((await list()).alerts[0]).toMatchObject({ state: "open", kind: "booked", canAdd: true });
    expect(alerts).toHaveLength(1);
  });

  it("reads words dressed as the app's alert as a text when they come to the texts address", async () => {
    const h = await house();
    await request(app)
      .post("/reminder-phone/airbnb").set("Authorization", `Bearer ${h.key}`).set("Content-Type", "text/plain").send(BOOKED());
    await check(h, true);
    expect(await nights(h)).toEqual([]);
    expect(await AirbnbText.findOne({ host: h.id }).lean()).toMatchObject({ from: "text" });
  });
});

describe("a guest's message", () => {
  // Nadia, 2026-12-24: her message came the minute her booking was confirmed.
  // TiMag said nothing for ten minutes and the night stayed open on TiBook.
  it("puts the stay on the calendar at once and says so", async () => {
    const h = await house();
    await send(h, MESSAGE());
    expect(await nights(h)).toEqual([{ night: arrival, room: h.rooms.Cozy, alias: "Sam", guests: 1, feed: false }]);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].title).toContain("Sam booked Cozy");
    expect(alerts[0].body).toBe("Added with 1 guest. Change it if there are more.");
    expect((await list()).alerts[0]).toMatchObject({ canFree: true, canAdd: false, words: "Just staying for a day" });
    await check(h);
    await check(h, true);
    expect(alerts).toHaveLength(1);
  });

  // Kunal, 2026-12-25: the phone said the stay was added and TiMag, open since
  // before it, went on showing King empty. TiMag asks for this stamp.
  it("moves the calendar's stamp, so a TiMag already open reads the stay", async () => {
    const h = await house();
    const stamp = async () => (await request(app).get("/day/stamp")).body.stamp;
    const before = await stamp();
    expect(await stamp()).toBe(before);
    await send(h, MESSAGE());
    const entered = await stamp();
    expect(entered).not.toBe(before);
    await new Promise((r) => setTimeout(r, 5));
    // Also when AirBnB's calendar takes the stay over, and when it comes off.
    await sync(h, "Cozy", 1);
    const taken = await stamp();
    expect(taken).not.toBe(entered);
    await new Promise((r) => setTimeout(r, 5));
    await dayResolvers.Mutation.unbookAirBnB(null, { calendar: h.calendar, guest: h.airbnb, bookings: [{ room: h.rooms.Cozy, date: arrival }] });
    expect(await stamp()).not.toBe(taken);
  });

  // David, 2026-12-30: "it will just be me", and TiMag said it was not told.
  it("takes how many are coming from plain words, and says whose they are", async () => {
    const h = await house();
    await send(h, MESSAGE().replace("Just staying for a day", "it will just be me. i used to live in Milpitas"));
    expect(alerts[0].body).toBe("Added with 1 guest, as Sam wrote.");
    expect((await list()).alerts[0]).toMatchObject({ guests: 1, canFree: true });
  });

  it("makes up the sofa bed when three are coming", async () => {
    const h = await house();
    await send(h, MESSAGE().replace("Just staying for a day", "There are 3 of us"));
    expect(alerts[0].body).toBe("Added with 3 guests, as Sam wrote.");
    const [day]: any[] = await Day.find({ calendar: h.calendar }).lean();
    expect(day.bookings[0]).toMatchObject({ numberOfGuests: 3, sofaBed: true });
  });

  it("frees the night with one tap when they only asked, and does not fill it again", async () => {
    const h = await house();
    await send(h, MESSAGE());
    const [a] = (await list()).alerts;
    expect((await freeNight(a.id)).status).toBe(200);
    expect(await nights(h)).toEqual([]);
    expect((await freeNight(a.id)).status).toBe(409);
    await send(h, MESSAGE().replace("Just staying for a day", "Hello?"));
    expect(await nights(h)).toEqual([]);
    expect(alerts).toHaveLength(1);
  });

  it("becomes AirBnB's own stay, once, and can no longer be freed here", async () => {
    const h = await house();
    await send(h, MESSAGE());
    const [a] = (await list()).alerts;
    await sync(h, "Cozy", 1);
    expect((await freeNight(a.id)).status).toBe(409);
    await check(h);
    expect(await nights(h)).toEqual([{ night: arrival, room: h.rooms.Cozy, alias: "Sam", guests: 1, feed: true }]);
    expect((await list()).alerts[0]).toMatchObject({ state: "done", canFree: false });
    expect(alerts).toHaveLength(1);
  });

  it("gives way to AirBnB's dates when its calendar has the stay from another day", async () => {
    const h = await house();
    await send(h, MESSAGE());
    await sync(h, "Cozy", 2, "HMLATE1234", addNights(arrival, -1));
    await check(h);
    expect(await nights(h)).toEqual([
      { night: addNights(arrival, -1), room: h.rooms.Cozy, alias: "Sam", guests: 1, feed: true },
      { night: arrival, room: h.rooms.Cozy, alias: "Sam", guests: 1, feed: true },
    ]);
  });

  it("takes the number of guests from the host, and turns on the sofa bed at three", async () => {
    const h = await house();
    await send(h, MESSAGE());
    const [a] = (await list()).alerts;
    expect((await request(app).post(`/airbnb-alert-host/${a.id}/guests`).send({ guests: 3 })).status).toBe(200);
    const [day]: any[] = await Day.find({ calendar: h.calendar }).lean();
    expect(day.bookings[0]).toMatchObject({ numberOfGuests: 3, sofaBed: true });
    expect((await request(app).post(`/airbnb-alert-host/${a.id}/guests`).send({ guests: 0 })).status).toBe(400);
  });

  it("changes nothing when somebody has the room, and says so at once", async () => {
    const h = await house();
    await direct(h, "Cozy");
    await send(h, MESSAGE());
    expect((await nights(h)).map((n) => n.alias)).toEqual([""]);
    expect(alerts[0].body).toContain("Jane Roe");
    expect(alerts[0].body).toContain("double booking");
    expect((await list()).alerts[0]).toMatchObject({ state: "open", canAdd: false, canFree: false });
  });

  it("about a stay on the calendar changes nothing, and buzzes once for the conversation", async () => {
    const h = await house();
    await sync(h, "Cozy", 1);
    await send(h, MESSAGE());
    await send(h, MESSAGE().replace("Just staying for a day", "What time is check-in?"));
    expect(await nights(h)).toHaveLength(1);
    expect((await list()).alerts.map((x: any) => x.state)).toEqual(["done", "done"]);
    expect(alerts).toHaveLength(1);
  });

  it("does not bring back a stay the host took off, or one that was cancelled", async () => {
    const h = await house();
    await send(h, MESSAGE());
    await Day.updateMany({ calendar: h.calendar }, { $set: { bookings: [] } });
    await check(h);
    await send(h, MESSAGE().replace("Just staying for a day", "So sorry"));
    expect(await nights(h)).toEqual([]);
    expect((await list()).alerts[0]).toMatchObject({ state: "open", canAdd: true });

    const k = await house();
    await send(k, fromApp("Reservation canceled", `Sam cancelled ${span(1)} at Opens to the yard`));
    await send(k, MESSAGE());
    expect(await nights(k)).toEqual([]);
  });

  it("comes off again when AirBnB says it is only a request", async () => {
    const h = await house();
    await send(h, MESSAGE());
    await send(h, fromApp("Reservation request", `Sam wants to stay ${span(1)} at Opens to the yard`));
    expect(await nights(h)).toEqual([]);
    expect(last().title).toContain("asks to book Cozy");
  });

  it("after a request is not a booking", async () => {
    const h = await house();
    await send(h, fromApp("Reservation request", `Sam wants to stay ${span(1)} at Opens to the yard`));
    await send(h, MESSAGE());
    expect(await nights(h)).toEqual([]);
  });

  it("says so when AirBnB's calendar still has not got it a day later, and keeps the night", async () => {
    const h = await house();
    await send(h, MESSAGE());
    // Not on the word of a calendar that could not be read.
    await dayLater(h, false);
    expect(alerts).toHaveLength(1);
    await dayLater(h);
    await dayLater(h);
    expect(alerts).toHaveLength(2);
    expect(last().body).toContain("After a day");
    expect((await list()).alerts[0]).toMatchObject({ state: "open", canFree: true });
    expect(await nights(h)).toHaveLength(1);
  });

  it("lets a last-minute stay be: AirBnB's calendar often never lists it", async () => {
    const h = await house();
    const tomorrow = addNights(houseToday(), 1);
    await send(h, fromApp(`${span(1, tomorrow)} • Opens to the yard • Smart toilet: Sam`, "Hi"));
    await dayLater(h);
    expect(alerts).toHaveLength(1);
    expect((await list()).alerts[0].state).toBe("done");
    expect(await nights(h)).toHaveLength(1);
  });

  it("hidden as right, still follows AirBnB's dates", async () => {
    const h = await house();
    await send(h, MESSAGE());
    const [a] = (await list()).alerts;
    expect((await request(app).post(`/airbnb-alert-host/${a.id}/dismiss`)).status).toBe(200);
    expect((await list()).alerts).toEqual([]);
    await sync(h, "Cozy", 2, "HMLATE1234", addNights(arrival, -1));
    await check(h);
    expect((await nights(h)).map((n) => n.feed)).toEqual([true, true]);
  });

  it("hidden as right is not asked about again a day later", async () => {
    const h = await house();
    await send(h, MESSAGE());
    await request(app).post(`/airbnb-alert-host/${(await list()).alerts[0].id}/dismiss`);
    await dayLater(h);
    expect(alerts).toHaveLength(1);
    expect(await nights(h)).toHaveLength(1);
  });

  it("asks which room a renamed listing is, once", async () => {
    const h = await house();
    await send(h, MESSAGE("Garden suite"));
    const [a] = (await list()).alerts;
    expect(a).toMatchObject({ room: "", listing: "Garden suite", canAdd: true });
    expect(await nights(h)).toEqual([]);
    await request(app).post(`/airbnb-alert-host/${a.id}/add`).send({ room: h.rooms.Chill, startDate: a.startDate, nights: 1, guest: "Sam", guests: 1 });
    await send(h, fromApp(`${span(1, addNights(arrival, 3))} • Garden suite • Smart toilet: Lee`, "Hi"));
    expect((await list()).alerts[0]).toMatchObject({ guest: "Lee", room: h.rooms.Chill, canFree: true });
  });

  // Another guest's stay on the same dates must not hide a booking.
  it("does not take another room's stay for this one when the listing is unknown", async () => {
    const h = await house();
    await sync(h, "King", 1);
    await send(h, MESSAGE("Garden suite"));
    await check(h, true);
    expect((await list()).alerts[0].state).toBe("open");
  });

  it("keeps a question about the door's passcode, and drops AirBnB's own codes", async () => {
    const h = await house();
    expect(await send(h, MESSAGE().replace("Just staying for a day", "What is the passcode?"))).toEqual({ saved: true, syncing: true });
    expect(await send(h, fromApp("Airbnb", "Your verification code is 123456"))).toEqual({ saved: false, syncing: false });
  });
});

describe("the other alerts", () => {
  it("a request is said at once and never entered", async () => {
    const h = await house();
    await send(h, fromApp("Reservation request", `Sam wants to stay ${span(1)} at Quiet queen`));
    await check(h);
    expect(await nights(h)).toEqual([]);
    expect(alerts[0].title).toContain("Sam asks to book Chill");
  });

  it("a request for a room TiMag has given away says so", async () => {
    const h = await house();
    await direct(h, "Chill");
    await send(h, fromApp("Reservation request", `Sam wants to stay ${span(1)} at Quiet queen`));
    await check(h);
    expect(alerts[0].body).toContain("Jane Roe");
  });

  it("a line under Checked lately can be deleted, and stays gone", async () => {
    const h = await house();
    await send(h, BOOKED());
    await sync(h, "Queen", 2);
    await check(h);
    const [a] = (await list()).alerts;
    expect(a.state).toBe("done");
    expect((await request(app).post(`/airbnb-alert-host/${a.id}/dismiss`)).status).toBe(200);
    expect((await list()).alerts).toEqual([]);
    await check(h, true);
    expect((await list()).alerts).toEqual([]);
    expect(await nights(h)).toHaveLength(2); // the stay itself stays
  });

  it("anything else is only listed", async () => {
    const h = await house();
    await send(h, fromApp("Sam left you a review", "Read it on Airbnb"));
    await check(h);
    expect((await list()).alerts[0]).toMatchObject({ state: "done", headline: "Sam left you a review" });
    expect(alerts).toEqual([]);
  });

  it("is for the host's account only", async () => {
    await house();
    user = { ...user, role: "TiBook" };
    expect((await request(app).get("/airbnb-alert-host")).status).toBeGreaterThanOrEqual(400);
  });
});

// Host, 2026-12-30, about Kain, who cancelled on the day and still blocked Chill:
// "by default we need to proactive remove the booking from TiMag and the
// cancelation fee matching to the profit … in order to get more booking ASAP".
// This replaced a test that a cancelled stay "is left for the host".
describe("an alert that a guest cancelled", () => {
  const CANCELLED = (n = 2, from = arrival, title = "Sam canceled their reservation") =>
    fromApp(title, `They were scheduled for ${span(n, from)} at Balcony + private bath • Smart toilet. We’ve updated your calendar so you can accept new reservations.`);
  /** A stay as the feed and the host left it, on any night, past ones too. */
  const stayOn = async (h: House, from: string, n: number, over: Record<string, unknown> = {}) => {
    const date = (key: string) => new Date(`${key}T00:00:00Z`);
    for (let i = 0; i < n; i++)
      await Day.create({
        calendar: h.calendar,
        date: date(addNights(from, i)),
        bookings: [{
          guest: h.airbnb, room: h.rooms.Queen, alias: "Sam", numberOfGuests: 2, duration: n, airbnbPrice: 147.02,
          startDate: date(from), endDate: date(addNights(from, n - 1)), description: feed("HMSAMS1111"), ...over,
        }],
      });
    // The alert always comes at least a moment after the stay was written.
    await new Promise((r) => setTimeout(r, 5));
  };
  const card = async () => (await list()).alerts.find((a: any) => a.kind === "cancelled");
  const act = (id: string, what: string, body: object = {}) => request(app).post(`/airbnb-alert-host/${id}/${what}`).send(body);

  it("takes the stay off at once and counts its payout as the fee, with no tap", async () => {
    const h = await house();
    await stayOn(h, arrival, 2);
    await send(h, CANCELLED());
    expect(await nights(h)).toEqual([]);
    expect(last().title).toContain("Sam cancelled");
    expect(last().body).toContain("took the stay off Queen, so the room is open again");
    expect(last().body).toContain("$147.02 was added to your profit, the stay's payout.");
    expect(await card()).toMatchObject({ state: "done", hasFee: true, fee: 147.02, payout: 147.02, canPutBack: true, canRemove: false });
    // Looked at again, and the same alert once more: one charge, one buzz.
    await check(h);
    await check(h, true);
    await send(h, CANCELLED());
    expect(alerts).toHaveLength(1);
    const charges: any[] = await Charge.find({ host: h.id }).lean();
    expect(charges).toHaveLength(1);
    expect(charges[0]).toMatchObject({
      alias: "Sam", label: "Cancellation", amount: 147.02, date: houseToday(), paid: true, roomName: "Queen", stayStart: arrival, stayNights: 2,
    });
    expect(String(charges[0].guest)).toBe(h.airbnb);
  });

  it("also a stay that starts today, which the sync never takes off", async () => {
    const h = await house();
    await stayOn(h, houseToday(), 1);
    await send(h, CANCELLED(1, houseToday()));
    expect(await nights(h)).toEqual([]);
  });

  it("also one TiMag put in itself, before AirBnB's calendar had it", async () => {
    const h = await house();
    await send(h, BOOKED());
    expect(await nights(h)).toHaveLength(2);
    await new Promise((r) => setTimeout(r, 5));
    await send(h, CANCELLED());
    await check(h, true);
    expect(await nights(h)).toEqual([]);
  });

  it("lets the host change the fee, take it out and put it in again", async () => {
    const h = await house();
    await stayOn(h, arrival, 2);
    await send(h, CANCELLED());
    const { id } = await card();
    for (const amount of ["", null, "73.51", -5, 1e9]) expect((await act(id, "fee", { amount })).status).toBe(400);
    expect((await card()).fee).toBe(147.02);
    for (const amount of [73.51, 0, 60]) {
      expect((await act(id, "fee", { amount })).status).toBe(200);
      expect((await card()).fee).toBe(amount);
      expect(await Charge.countDocuments({ host: h.id })).toBe(amount ? 1 : 0);
    }
  });

  it("makes no fee up when the stay's payout was never typed in", async () => {
    const h = await house();
    await stayOn(h, arrival, 2, { airbnbPrice: 0 });
    await send(h, CANCELLED());
    expect(await nights(h)).toEqual([]);
    expect(last().body).toContain("No fee was added, because TiMag has no payout");
    expect(await card()).toMatchObject({ hasFee: true, fee: 0, payout: 0 });
    expect(await Charge.countDocuments({ host: h.id })).toBe(0);
  });

  it("adds none beside a fee the host has already typed in", async () => {
    const h = await house();
    await stayOn(h, arrival, 2);
    await Charge.create({ host: h.id, guest: h.airbnb, alias: "Sam", label: "Cancellation", amount: 80, date: houseToday(), paid: true });
    await send(h, CANCELLED());
    expect(last().body).toContain("Your own charge of $80.00 counts already.");
    expect(await Charge.countDocuments({ host: h.id })).toBe(1);
  });

  it("keeps the fee when the host hides the note", async () => {
    const h = await house();
    await stayOn(h, arrival, 2);
    await send(h, CANCELLED());
    expect((await act((await card()).id, "dismiss")).status).toBe(200);
    await check(h, true);
    expect((await list()).alerts).toEqual([]);
    expect(await Charge.countDocuments({ host: h.id })).toBe(1);
    expect(await nights(h)).toEqual([]);
  });

  it("puts the stay back whole when they are coming after all", async () => {
    const h = await house();
    await stayOn(h, arrival, 2);
    const before: any[] = await Day.find({ calendar: h.calendar }).sort({ date: 1 }).lean();
    await send(h, CANCELLED());
    expect((await act((await card()).id, "restore")).status).toBe(200);
    const after: any[] = await Day.find({ calendar: h.calendar }).sort({ date: 1 }).lean();
    expect(after.map((d) => d.bookings)).toEqual(before.map((d) => d.bookings));
    // The fee was for a cancellation that did not happen.
    expect(await Charge.countDocuments({ host: h.id })).toBe(0);
    await check(h, true);
    expect(await nights(h)).toHaveLength(2);
  });

  it("does not put it back over a guest who has taken the room since", async () => {
    const h = await house();
    await stayOn(h, arrival, 2);
    await send(h, CANCELLED());
    await direct(h, "Queen");
    const res = await act((await card()).id, "restore");
    expect(res.status).toBe(409);
    expect(res.body.error).toContain("Jane Roe");
    expect(await nights(h)).toHaveLength(1);
  });

  it("never takes off a stay by itself on a text, which anyone can send", async () => {
    const h = await house();
    await stayOn(h, arrival, 2);
    await send(h, `Airbnb: Reservation canceled. Sam cancelled ${span(2)} at Balcony + private bath.`);
    await check(h, true);
    expect(await nights(h)).toHaveLength(2);
    const a = await card();
    expect(a).toMatchObject({ state: "open", canRemove: true, hasFee: false });
    expect((await act(a.id, "remove")).status).toBe(200);
    expect(await nights(h)).toEqual([]);
    expect(await card()).toMatchObject({ state: "done", canRemove: false, fee: 147.02 });
    expect((await act(a.id, "remove")).status).toBe(409);
  });

  it("counts one fee when the text and the app both say it", async () => {
    const h = await house();
    await stayOn(h, arrival, 2);
    await send(h, CANCELLED());
    await send(h, `Airbnb: Reservation canceled. Sam cancelled ${span(2)} at Balcony + private bath.`);
    await check(h, true);
    expect((await list()).alerts.filter((a: any) => a.hasFee)).toHaveLength(1);
    expect(await Charge.countDocuments({ host: h.id })).toBe(1);
    expect(alerts).toHaveLength(1);
  });

  // Somebody may be asleep in the room.
  it("leaves a stay that has started to the host", async () => {
    const h = await house();
    await stayOn(h, addNights(houseToday(), -1), 3);
    await send(h, CANCELLED(3, addNights(houseToday(), -1)));
    await check(h, true);
    expect(await nights(h)).toHaveLength(3);
    expect(await card()).toMatchObject({ canRemove: true });
    expect(last().body).toContain("already started");
  });

  it("does not touch another guest in that room, whoever booked them in", async () => {
    const h = await house();
    await stayOn(h, arrival, 2, { alias: "Lee" });
    await send(h, CANCELLED());
    await check(h, true);
    expect((await nights(h)).map((n) => n.alias)).toEqual(["Lee", "Lee"]);
    expect((await card()).detail).toContain("Lee has Queen from that day");
    expect(await card()).toMatchObject({ canRemove: false });
  });

  it("never takes off a guest who booked with the house directly", async () => {
    const h = await house();
    await direct(h, "Queen");
    await send(h, CANCELLED(1, arrival, "Jane canceled their reservation"));
    await check(h, true);
    expect(await nights(h)).toHaveLength(1);
  });

  it("asks when the stay has no name, or the alert has none", async () => {
    const h = await house();
    await stayOn(h, arrival, 2, { alias: "" });
    // A stay is dated to the second, so it is told from one made after the alert.
    await send(h, CANCELLED());
    expect(await nights(h)).toHaveLength(2);
    expect(await card()).toMatchObject({ canRemove: true });
    await Day.updateMany({ calendar: h.calendar }, { $set: { "bookings.$[].alias": "Lee" } });
    await AirbnbText.deleteMany({ host: h.id });
    await send(h, CANCELLED(2, arrival, "Reservation canceled"));
    expect(await nights(h)).toHaveLength(2);
    expect((await card()).detail).toContain("TiMag has Lee there");
  });

  // The room is sold again within the hour, to somebody else or to the same guest.
  it("takes off one stay and never the next one in the room", async () => {
    const h = await house();
    await stayOn(h, arrival, 2);
    await send(h, CANCELLED());
    await sync(h, "Queen", 2, "HMNEXT2222");
    await Day.updateMany({ calendar: h.calendar }, { $set: { "bookings.$[].alias": "Sam" } });
    const there = (await nights(h)).length;
    expect(there).toBeGreaterThan(0);
    await check(h);
    await check(h, true);
    expect(await nights(h)).toHaveLength(there);
  });

  it("remembers the payout of a stay the host had already taken off", async () => {
    const h = await house();
    await stayOn(h, arrival, 2);
    const day: any = await Day.findOne({ calendar: h.calendar }).lean();
    await dayResolvers.Mutation.unbookGuest(null, { _id: String(day.bookings[0]._id) } as any);
    await send(h, CANCELLED());
    expect(await card()).toMatchObject({ state: "done", hasFee: true, fee: 147.02 });
    // And the sync, which would have brought it back, leaves it out from now on.
    expect(await CancelledStay.countDocuments({ calendar: h.calendar, code: "HMSAMS1111", stopped: true })).toBe(1);
  });

  it("says so when AirBnB's calendar still lists the stay hours later", async () => {
    const h = await house();
    await stayOn(h, arrival, 2);
    await send(h, CANCELLED());
    await act((await card()).id, "fee", { amount: 50 });
    await CancelledStay.updateMany({}, { $set: { listedAt: new Date(Date.now() + 5 * 60 * 60 * 1000) } });
    await check(h);
    expect(alerts).toHaveLength(1);
    await CancelledStay.updateMany({}, { $set: { listedAt: new Date(Date.now() + 7 * 60 * 60 * 1000) } });
    await check(h);
    await check(h);
    expect(alerts).toHaveLength(2);
    expect(await card()).toMatchObject({ state: "open", canPutBack: true, fee: 50 });
    expect((await act((await card()).id, "restore")).status).toBe(200);
    expect(await nights(h)).toHaveLength(2);
    // The fee was for a cancellation that did not happen.
    expect(await Charge.countDocuments({ host: h.id })).toBe(0);
  });

  it("lets the host add the fee of a stay TiMag never had", async () => {
    const h = await house();
    await send(h, CANCELLED());
    expect(await card()).toMatchObject({ state: "done", hasFee: true, fee: 0, canPutBack: false });
    expect((await act((await card()).id, "fee", { amount: 20 })).status).toBe(200);
    expect(await Charge.countDocuments({ host: h.id, amount: 20, alias: "Sam" })).toBe(1);
  });
});
