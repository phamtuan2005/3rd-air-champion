import express from "express";
import request from "supertest";
import stayChangeRoute from "../stayChangeRoute";
import stayChangeHostRoute from "../stayChangeHostRoute";
import StayChangeRequest from "../../model/stayChangeRequestSchema";
import GuestMessage from "../../model/guestMessageSchema";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import Day from "../../model/daySchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { hostMessageFor, readStayChange, refundFor } from "../../util/stayChange";

// A guest asking TiBook to move or cancel a stay. Each case is a way the
// request could reach the host wrong: about somebody else's stay, as two
// requests that contradict each other, or not reaching them at all.

let user: any = {};
const app = express();
app.use(express.json());
app.use((req: any, _res, next) => {
  req.user = user;
  next();
});
app.use("/stay-change", stayChangeRoute);
app.use("/stay-change-host", stayChangeHostRoute);

let seq = 0;
const setup = async () => {
  seq += 1;
  const host: any = await createMockHost(`stay-change-${seq}-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  const room: any = await new Room({ host: host._id, name: "King", price: 90, roomCode: "K" }).save();
  const guest: any = await new Guest({ name: "Mai Tran", phone: "408-555-1234", host: host._id, numberOfGuests: 1 }).save();
  // A stay is written onto every night it covers.
  for (const d of ["2099-03-01", "2099-03-02", "2099-03-03"]) {
    await new Day({
      calendar: calendar._id,
      date: new Date(`${d}T00:00:00.000Z`),
      bookings: [
        {
          room: room._id,
          guest: guest._id,
          price: 90,
          duration: 3,
          startDate: new Date("2099-03-01T00:00:00.000Z"),
          endDate: new Date("2099-03-03T00:00:00.000Z"),
        },
      ],
    }).save();
  }
  user = { hostId: String(host._id), role: "host" };
  return { host: String(host._id), room: String(room._id), calendar: String(calendar._id), guest: String(guest._id) };
};

const ask = (s: { host: string; room: string }, body: object = {}) =>
  request(app)
    .post("/stay-change/create")
    .send({ host: s.host, guestPhone: "(408) 555-1234", kind: "cancel", stayDate: "2099-03-01", room: s.room, duration: 3, ...body });

describe("reading a change request", () => {
  const base = { kind: "reschedule", stayDate: "2027-03-01", room: "r", duration: 3, newDate: "2027-03-10", newDuration: 2 };

  it("needs new dates for a reschedule, and not the ones already booked", () => {
    expect(readStayChange({ ...base, newDate: "" }, "2027-01-01").ok).toBe(false);
    expect(readStayChange({ ...base, newDate: "2027-03-01", newDuration: 3 }, "2027-01-01").ok).toBe(false);
    expect(readStayChange(base, "2027-01-01").ok).toBe(true);
  });

  it("refuses a stay that is already over, and new dates in the past", () => {
    expect(readStayChange({ ...base, kind: "cancel" }, "2027-03-04").ok).toBe(false);
    expect(readStayChange({ ...base, newDate: "2027-02-01" }, "2027-02-15").ok).toBe(false);
  });

  // The host reads English whatever language TiBook was in, and must see the
  // check-out day, not just the first night.
  it("tells the host both stays in full, check-out included", () => {
    const r = readStayChange({ ...base, note: "Flight moved" }, "2027-01-01");
    if (!r.ok) throw new Error(r.error);
    const text = hostMessageFor(r.value, "King");
    expect(text).toContain("King");
    expect(text).toContain("Mon Mar 1 – Thu Mar 4, 2027 (3 nights)");
    expect(text).toContain("Wed Mar 10 – Fri Mar 12, 2027 (2 nights)");
    expect(text).toContain("Flight moved");
  });

  // For the refund a reschedule is a cancellation plus a new booking (host,
  // 2026-12-07): moving a stay the day before must not keep the full amount.
  it("refunds a change of dates as if the stay were cancelled", () => {
    const r = readStayChange(base, "2027-01-01");
    if (!r.ok) throw new Error(r.error);
    expect(refundFor("2027-03-01", "2027-02-28", 14, 7)).toEqual({ tier: "none", daysBefore: 1 });
    expect(refundFor("2027-03-01", "2027-02-20", 14, 7)).toEqual({ tier: "half", daysBefore: 9 });
    expect(refundFor("2027-03-01", "2027-02-01", 14, 7)).toEqual({ tier: "full", daysBefore: 28 });
    expect(refundFor("2027-03-01", "2027-02-01", null, 7)).toBeNull();
    const text = hostMessageFor(r.value, "King", refundFor("2027-03-01", "2027-02-28", 14, 7));
    expect(text).toContain("counts as cancelling this stay — no refund (1 day before check-in)");
    expect(hostMessageFor(r.value, "King", refundFor("2027-03-01", "2027-02-20", 14, 7), 305)).toContain(
      "50% refund (9 days before check-in): 50% of $305 = $152.50"
    );
    const cancel = readStayChange({ ...base, kind: "cancel" }, "2027-01-01");
    if (!cancel.ok) throw new Error(cancel.error);
    expect(hostMessageFor(cancel.value, "King", refundFor("2027-03-01", "2027-02-20", 14, 7))).toContain(
      "Policy: 50% refund (9 days before check-in)."
    );
  });
});

describe("a guest asking to move or cancel a stay", () => {
  it("is written down and lands in the host's inbox as the guest", async () => {
    const s = await setup();
    const res = await ask(s);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ kind: "cancel", status: "pending", stayDate: "2099-03-01" });
    const msgs = await GuestMessage.find({ host: s.host });
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatchObject({ sender: "guest", guestName: "Mai Tran", readByHost: false });
    expect(msgs[0].body).toContain("Cancellation request");
  });

  // Without this, anyone could ask the host to cancel a stranger's stay by
  // guessing a date, and it would arrive looking like the guest's own.
  it("refuses a stay that is not on the calendar under this phone", async () => {
    const s = await setup();
    expect((await ask(s, { guestPhone: "650-555-0000" })).status).toBe(404);
    expect((await ask(s, { stayDate: "2099-03-02" })).status).toBe(404);
    expect(await StayChangeRequest.countDocuments({ host: s.host })).toBe(0);
    expect(await GuestMessage.countDocuments({ host: s.host })).toBe(0);
  });

  it("keeps one open request per stay — the latest is the one that stands", async () => {
    const s = await setup();
    await ask(s, { kind: "reschedule", newDate: "2099-03-10", newDuration: 3 });
    await ask(s, { kind: "cancel" });
    const open = await StayChangeRequest.find({ host: s.host, status: "pending" });
    expect(open).toHaveLength(1);
    expect(open[0].kind).toBe("cancel");
  });

  it("lets the guest take it back, and tells the host", async () => {
    const s = await setup();
    const { body } = await ask(s);
    const res = await request(app).post("/stay-change/withdraw").send({ host: s.host, phone: "4085551234", id: body.id });
    expect(res.body.status).toBe("withdrawn");
    const listed = await request(app).post("/stay-change/guest").send({ host: s.host, phone: "4085551234" });
    expect(listed.body).toHaveLength(0);
    expect(await GuestMessage.countDocuments({ host: s.host })).toBe(2);
  });

  it("never lets one phone withdraw another guest's request", async () => {
    const s = await setup();
    const { body } = await ask(s);
    const res = await request(app).post("/stay-change/withdraw").send({ host: s.host, phone: "6505550000", id: body.id });
    expect(res.status).toBe(404);
    expect((await StayChangeRequest.findById(body.id))?.status).toBe("pending");
  });
});

describe("the host answering", () => {
  it("lists requests and marks one declined, which the guest then sees", async () => {
    const s = await setup();
    const { body } = await ask(s);
    const list = await request(app).get("/stay-change-host");
    expect(list.body.map((r: any) => r.id)).toEqual([body.id]);
    expect(list.body[0].guestPhone).toBe("(408) 555-1234");
    await request(app).patch("/stay-change-host/status").send({ id: body.id, status: "declined" });
    const guestSees = await request(app).post("/stay-change/guest").send({ host: s.host, phone: "4085551234" });
    expect(guestSees.body[0].status).toBe("declined");
  });

  // TiBook holds a valid token of its own; the list carries every guest's phone.
  it("turns TiBook's own token away", async () => {
    const s = await setup();
    await ask(s);
    user = { hostId: s.host, role: "TiBook" };
    expect((await request(app).get("/stay-change-host")).status).toBe(403);
  });

  // The host pressed "Cancelled — done" as the cancel itself, and the stay
  // stayed booked, holding the room, until they unbooked it by hand (2026-12-18).
  it("takes a cancelled stay off the calendar when it is marked done, and only that stay", async () => {
    const s = await setup();
    // The same guest back in the same room later on: not part of this request.
    await new Day({
      calendar: s.calendar,
      date: new Date("2099-03-10T00:00:00.000Z"),
      bookings: [
        {
          room: s.room,
          guest: s.guest,
          price: 90,
          duration: 1,
          startDate: new Date("2099-03-10T00:00:00.000Z"),
          endDate: new Date("2099-03-10T00:00:00.000Z"),
        },
      ],
    }).save();
    const { body } = await ask(s);
    const res = await request(app).patch("/stay-change-host/status").send({ id: body.id, status: "done" });
    expect(res.status).toBe(200);
    const left = await Day.find({ calendar: s.calendar, "bookings.0": { $exists: true } }).sort({ date: 1 });
    expect(left.map((d: any) => d.date.toISOString().slice(0, 10))).toEqual(["2099-03-10"]);
    expect((await StayChangeRequest.findById(body.id))?.status).toBe("done");
  });

  // Already cancelled on the calendar by hand: only the marking is left.
  it("still marks a cancel done when the stay is already gone", async () => {
    const s = await setup();
    const { body } = await ask(s);
    await Day.updateMany({ calendar: s.calendar }, { $set: { bookings: [] } });
    const res = await request(app).patch("/stay-change-host/status").send({ id: body.id, status: "done" });
    expect(res.status).toBe(200);
    expect((await StayChangeRequest.findById(body.id))?.status).toBe("done");
  });

  // A move may need another room or another guest moved: the host does it.
  it("leaves the calendar alone when a move or a decline is marked", async () => {
    const s = await setup();
    const move = await ask(s, { kind: "reschedule", newDate: "2099-04-01", newDuration: 3 });
    await request(app).patch("/stay-change-host/status").send({ id: move.body.id, status: "done" });
    const cancel = await ask(s);
    await request(app).patch("/stay-change-host/status").send({ id: cancel.body.id, status: "declined" });
    expect(await Day.countDocuments({ calendar: s.calendar, "bookings.0": { $exists: true } })).toBe(3);
  });

  it("cannot answer another house's request", async () => {
    const s = await setup();
    const { body } = await ask(s);
    const other: any = await createMockHost(`other-house-${Date.now()}@example.com`);
    user = { hostId: String(other._id), role: "host" };
    const res = await request(app).patch("/stay-change-host/status").send({ id: body.id, status: "done" });
    expect(res.status).toBe(404);
    expect((await StayChangeRequest.findById(body.id))?.status).toBe("pending");
  });
});
