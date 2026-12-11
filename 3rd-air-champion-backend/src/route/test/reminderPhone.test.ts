import express from "express";
import request from "supertest";
import { phoneRouter, hostRouter, resetPhoneMisses, setPhoneClock } from "../reminderPhoneRoute";
import Host from "../../model/hostSchema";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import Day from "../../model/daySchema";
import SentReminder from "../../model/sentReminderSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { hashPhoneKey } from "../../util/reminderPhone";

// The host's phone texting tomorrow's guests by itself. The key hands out
// guests' phone numbers and the door code, so most of what is pinned here is
// who can get an answer at all; the rest is that each guest is texted once.

let user: any = null;
const app = express();
app.use(express.json());
app.use("/reminder-phone", phoneRouter);
app.use((req: any, _res, next) => {
  if (user) req.user = user;
  next();
});
app.use("/reminder-phone-host", hostRouter);

// 8 AM at the house on Dec 11; tomorrow is Dec 12.
const EIGHT_AM = new Date("2026-12-11T16:00:00Z");
const TOMORROW = "2026-12-12";

let seq = 0;
const house = async () => {
  seq += 1;
  const host: any = await createMockHost(`reminder-phone-${seq}-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  await Host.updateOne({ _id: host._id }, { $set: { calendar: calendar._id, doorCode: "4321" } });
  const king: any = await new Room({ host: host._id, name: "King", price: 90, roomCode: "K1" }).save();
  const queen: any = await new Room({ host: host._id, name: "Queen", price: 80, roomCode: "Q1" }).save();
  const mai: any = await new Guest({ name: "Mai Tran", phone: "408-555-0101", host: host._id, numberOfGuests: 1 }).save();
  const eddie: any = await new Guest({ name: "Eddie Lo", phone: "408-555-0202", host: host._id, numberOfGuests: 1 }).save();
  const at = (d: string) => new Date(`${d}T00:00:00.000Z`);
  await new Day({
    calendar: calendar._id,
    date: at(TOMORROW),
    bookings: [
      { room: king._id, guest: mai._id, duration: 1, startDate: at(TOMORROW), endDate: at(TOMORROW) },
      { room: queen._id, guest: eddie._id, duration: 1, startDate: at(TOMORROW), endDate: at(TOMORROW), reserved: true },
    ],
  }).save();
  user = { hostId: String(host._id), role: "host" };
  const key = (await request(app).post("/reminder-phone-host/key").send({ confirm: true })).body.key as string;
  user = null;
  return { host: String(host._id), key, mai: String(mai._id), king: String(king._id) };
};

const next = (key: string) => request(app).post("/reminder-phone/next").set("Authorization", `Bearer ${key}`);

beforeEach(() => {
  resetPhoneMisses();
  setPhoneClock(() => EIGHT_AM);
  user = null;
});

describe("turning the phone on", () => {
  it("shows the key once and keeps only its hash", async () => {
    const { host, key } = await house();
    expect(key).toMatch(/^ttr_/);
    const saved: any = await Host.findById(host).lean();
    expect(saved.reminderPhoneKeyHash).toBe(hashPhoneKey(key));
    expect(JSON.stringify(saved)).not.toContain(key);
  });

  it("is for the host and cohosts only", async () => {
    const { host } = await house();
    user = { hostId: host, role: "TiBook" };
    expect((await request(app).post("/reminder-phone-host/key").send({ confirm: true })).status).toBe(403);
    user = null;
    expect((await request(app).post("/reminder-phone-host/key").send({ confirm: true })).status).toBe(401);
  });

  it("asks first", async () => {
    const { host } = await house();
    user = { hostId: host, role: "host" };
    expect((await request(app).post("/reminder-phone-host/key").send({})).status).toBe(400);
  });

  it("brings the host's template along", async () => {
    const { host } = await house();
    user = { hostId: host, role: "host" };
    const { key } = (
      await request(app).post("/reminder-phone-host/key").send({ confirm: true, template: "Hi {{name}}, code {{doorCode}}", knowsRules: true })
    ).body;
    user = null;
    expect((await next(key)).body.message).toBe("Hi Mai Tran, code 4321");
  });
});

describe("the phone asking for the next reminder", () => {
  it("hands out tomorrow's reminder once, ticked as sent by the phone", async () => {
    const { host, key, mai, king } = await house();
    const first = await next(key);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ due: true, phone: "+14085550101", left: 0 });
    expect(first.body.message).toContain("door code is 4321");

    const tick: any = await SentReminder.findOne({ host }).lean();
    expect(tick).toMatchObject({ taskId: `${TOMORROW}-${TOMORROW}-${mai}-${king}`, sentBy: "Phone" });

    // Eddie's stay is held, so it is the host's call: nothing more is due.
    expect((await next(key)).body.due).toBe(false);
  });

  it("does not text a guest the host already reminded from the To Do", async () => {
    const { host, key, mai, king } = await house();
    await SentReminder.create({ host, taskId: `${TOMORROW}-${TOMORROW}-${mai}-${king}`, sentBy: "Anh-Tuan" });
    expect((await next(key)).body.due).toBe(false);
  });

  it("waits for 7 AM at the house", async () => {
    const { key } = await house();
    setPhoneClock(() => new Date("2026-12-11T14:30:00Z")); // 6:30 AM Pacific
    expect((await next(key)).body).toMatchObject({ due: false });
    setPhoneClock(() => new Date("2026-12-11T15:00:00Z")); // 7:00 AM Pacific
    expect((await next(key)).body).toMatchObject({ due: true });
  });

  it("refuses a wrong key, a missing one, and a turned-off one", async () => {
    const { host, key } = await house();
    expect((await request(app).post("/reminder-phone/next")).status).toBe(401);
    expect((await next(key.slice(0, -1) + (key.endsWith("A") ? "B" : "A"))).status).toBe(401);

    user = { hostId: host, role: "host" };
    await request(app).post("/reminder-phone-host/off");
    user = null;
    expect((await next(key)).status).toBe(401);
  });

  it("stops the old key the moment a new one is made", async () => {
    const { host, key } = await house();
    user = { hostId: host, role: "host" };
    const fresh = (await request(app).post("/reminder-phone-host/key").send({ confirm: true })).body.key;
    user = null;
    expect((await next(key)).status).toBe(401);
    expect((await next(fresh)).status).toBe(200);
  });

  it("slows down someone guessing", async () => {
    for (let i = 0; i < 10; i++) await next("ttr_wrong");
    expect((await next("ttr_wrong")).status).toBe(429);
  });
});
