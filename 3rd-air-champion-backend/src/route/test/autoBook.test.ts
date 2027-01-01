import express from "express";
import request from "supertest";
import { phoneRouter, hostRouter, resetPhoneMisses, setPhoneClock } from "../reminderPhoneRoute";
import Host from "../../model/hostSchema";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import Day from "../../model/daySchema";
import BookingRequest from "../../model/bookingRequestSchema";
import LastMinuteDeal from "../../model/lastMinuteDealSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { createBookingRequest } from "../../util/createBookingRequest";
import { addNights, houseToday } from "../../util/houseNights";

// Host, 2026-12-17: "auto accept and book the guests in. Then auto send them
// the confirmation via phone", for everyone; a new guest is added at the
// rooms' default rates and texted the welcome first, then the confirmation.
// What is pinned: what gets booked (and at what price), what is left to the
// host, and that the phone hands out each text once, in that order.

let user: any = null;
const app = express();
app.use(express.json());
app.use("/reminder-phone", phoneRouter);
app.use((req: any, _res, next) => {
  if (user) req.user = user;
  next();
});
app.use("/reminder-phone-host", hostRouter);

const today = houseToday();
const tomorrow = addNights(today, 1);

let seq = 0;
const house = async () => {
  seq += 1;
  const host: any = await createMockHost(`auto-book-${seq}-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  await Host.updateOne(
    { _id: host._id },
    { $set: { calendar: calendar._id, cancellationFullRefundDays: 7, cancellationHalfRefundDays: 3 } },
  );
  const king: any = await new Room({ host: host._id, name: "King", price: 80, roomCode: "K1" }).save();
  const queen: any = await new Room({ host: host._id, name: "Queen", price: 70, roomCode: "Q1" }).save();
  user = { hostId: String(host._id), role: "host" };
  const key = (await request(app).post("/reminder-phone-host/key").send({ confirm: true })).body.key as string;
  user = null;
  return { host: String(host._id), calendar: String(calendar._id), king: String(king._id), queen: String(queen._id), key };
};

const ask = (h: { host: string }, o: { room: string; date?: string; duration?: number; name?: string; phone?: string }) =>
  createBookingRequest({
    host: h.host,
    guestName: o.name ?? "Lan Pham",
    guestPhone: o.phone ?? "408-555-0177",
    date: o.date ?? tomorrow,
    room: o.room,
    duration: o.duration ?? 2,
    numberOfGuests: 1,
  });

// The phone asks after the texts have settled (util/autoBookTexts).
const next = (key: string) => request(app).post("/reminder-phone/next").set("Authorization", `Bearer ${key}`);

beforeEach(() => {
  resetPhoneMisses();
  setPhoneClock(() => new Date(Date.now() + 10_000));
  user = null;
  delete process.env.AUTO_BOOK_REQUESTS;
});

describe("a new guest asks for a free room", () => {
  it("is added with no rate of their own, booked HELD, and texted the welcome, then the confirmation", async () => {
    const h = await house();
    const saved: any = await ask(h, { room: h.king, name: "Lan (Anna) Pham" });
    expect(saved.status).toBe("confirmed");

    const guest: any = await Guest.findOne({ host: h.host }).lean();
    expect(guest.name).toBe("Lan Anna Pham"); // brackets the guest list refuses, not the booking
    // They follow the room's weekday prices until the host sets a rate (2026-12-31).
    expect(guest.pricing).toEqual([]);

    // By the day, not the exact instant: bookDays stores the night at midnight
    // in the server's own zone (UTC on the server, Pacific on a laptop).
    const night: any = await Day.findOne({
      calendar: h.calendar,
      date: { $gte: new Date(`${tomorrow}T00:00:00Z`), $lt: new Date(`${addNights(tomorrow, 1)}T00:00:00Z`) },
    }).lean();
    expect(night.bookings).toHaveLength(1);
    expect(night.bookings[0]).toMatchObject({ price: 80, reserved: true, duration: 2 });

    const welcome = await next(h.key);
    expect(welcome.body).toMatchObject({ due: true, phone: "+14085550177" });
    expect(welcome.body.message).toContain("Thank you for booking your first stay with us");
    expect(welcome.body.message).not.toContain("returning guest");
    // No rate of their own to list; the confirmation gives the price booked.
    expect(welcome.body.message).not.toContain("Your nightly");

    const confirmation = await next(h.key);
    expect(confirmation.body.due).toBe(true);
    expect(confirmation.body.message).toContain("Your bookings for");
    expect(confirmation.body.message).toContain("2 nights, King, $80 * 2 = $160");
    expect(confirmation.body.message).toContain("To pay = $160");

    // Each once.
    expect((await next(h.key)).body.due).toBe(false);
  });
});

// Busy weeknights (host, 2026-12-31: "Monday, Tue, Wed, Thurs peak, Friday,
// Sat, Sun low"): a guest with no rate of their own pays the room's Mon–Thu
// rate on those nights, as TiBook showed them; one with their own rate does not.
describe("a room priced Mon–Thu higher", () => {
  // The next Thursday at least two days off, so the stay is Thu and Fri nights.
  const thursday = (() => {
    let d = addNights(today, 2);
    while (new Date(`${d}T00:00:00Z`).getUTCDay() !== 4) d = addNights(d, 1);
    return d;
  })();

  it("charges a new guest the busy-night rate on Thursday and the quiet one on Friday", async () => {
    const h = await house();
    await Room.updateOne({ _id: h.king }, { $set: { price: 84, peakPrice: 90 } });
    const saved: any = await ask(h, { room: h.king, date: thursday, duration: 2, phone: "408-555-0191" });
    expect(saved.status).toBe("confirmed");
    const asked: any = await BookingRequest.findById(saved._id).lean();
    expect(asked.autoBook.price).toBe(84);
    expect(asked.autoBook.fees).toEqual([expect.objectContaining({ label: "Mon–Thu nights", amount: 6 })]);
  });

  it("keeps a guest on their own rate on every night", async () => {
    const h = await house();
    await Room.updateOne({ _id: h.king }, { $set: { price: 84, peakPrice: 90 } });
    await new Guest({ host: h.host, name: "Minh Example", phone: "408-555-0192", pricing: [{ room: h.king, price: 75 }] }).save();
    const saved: any = await ask(h, { room: h.king, date: thursday, duration: 2, name: "Minh Example", phone: "408-555-0192" });
    const asked: any = await BookingRequest.findById(saved._id).lean();
    expect(asked.autoBook.price).toBe(75);
    expect(asked.autoBook.fees ?? []).toEqual([]);
  });

  // Host, 2026-12-31: any price on any night. A higher price the host set on
  // one night is charged on that night to a guest without their own rate, and
  // never raises a rate agreed with a guest.
  const farOff = addNights(today, 40);
  it("charges a new guest a higher price the host set on one night of the stay", async () => {
    const h = await house();
    await new LastMinuteDeal({ host: h.host, room: h.king, night: farOff, price: 110 }).save();
    const saved: any = await ask(h, { room: h.king, date: farOff, duration: 2, phone: "408-555-0193" });
    expect(saved.status).toBe("confirmed");
    const asked: any = await BookingRequest.findById(saved._id).lean();
    expect(asked.autoBook.price).toBe(80);
    expect(asked.autoBook.fees).toEqual([expect.objectContaining({ label: "Nights at a set price", amount: 30 })]);
    await next(h.key); // the welcome
    expect((await next(h.key)).body.message).toContain("To pay = $190");
  });

  it("does not raise a guest's own rate on a night the host set higher", async () => {
    const h = await house();
    await new Guest({ host: h.host, name: "Minh Example", phone: "408-555-0194", pricing: [{ room: h.king, price: 75 }] }).save();
    await new LastMinuteDeal({ host: h.host, room: h.king, night: farOff, price: 110 }).save();
    const saved: any = await ask(h, { room: h.king, date: farOff, duration: 2, name: "Minh Example", phone: "408-555-0194" });
    const asked: any = await BookingRequest.findById(saved._id).lean();
    expect(asked.autoBook.price).toBe(75);
    expect(asked.autoBook.fees ?? []).toEqual([]);
  });
});

describe("a guest the house knows", () => {
  it("is booked at their own rate, less loyalty and their unused credit, and gets the confirmation only", async () => {
    const h = await house();
    await new Guest({
      name: "Mai Tran",
      phone: "(408) 555-0101",
      host: h.host,
      numberOfGuests: 1,
      pricing: [{ room: h.queen, price: 60 }],
      loyaltyDiscountPerNight: 5,
      credits: [{ amount: 20, givenOn: today }],
    }).save();
    const saved: any = await ask(h, { room: h.queen, name: "Mai", phone: "+1 408 555 0101", duration: 3 });
    expect(saved.status).toBe("confirmed");
    expect(await Guest.countDocuments({ host: h.host })).toBe(1);
    const mai: any = await Guest.findOne({ host: h.host }).lean();
    expect(mai.credits[0]).toMatchObject({ used: true, usedOn: today });

    const text = (await next(h.key)).body;
    expect(text.message).toContain("Hi Mai Tran,");
    expect(text.message).toContain("Your additional bookings for");
    expect(text.message).toContain("3 nights, Queen, $60 * 3 = $180");
    expect(text.message).toContain("Loyalty discount = -$15");
    expect(text.message).toContain("Your credit = -$20");
    expect(text.message).toContain("To pay = $145");
    expect((await next(h.key)).body.due).toBe(false);
  });

  it("is charged the deal price on a last-minute deal night", async () => {
    const h = await house();
    await new LastMinuteDeal({ host: h.host, room: h.king, night: tomorrow, price: 55 }).save();
    await ask(h, { room: h.king, phone: "408-555-0123" });
    await next(h.key); // the welcome
    const text = (await next(h.key)).body.message;
    expect(text).toContain("* Last-minute deal: -$25");
    expect(text).toContain("To pay = $135");
  });

  // AnhTuan, 2026-12-29: a $57 deal must not cost a guest $57 who normally
  // pays $55 ($60 less a $5 loyalty discount). The deal was weighed against
  // the $60, so it "saved" $3 and took the $5 away.
  const loyal = (h: { host: string; king: string }) =>
    new Guest({
      name: "Mai Tran",
      phone: "408-555-0101",
      host: h.host,
      numberOfGuests: 1,
      pricing: [{ room: h.king, price: 60 }],
      loyaltyDiscountPerNight: 5,
    }).save();

  it("keeps a loyalty guest on what they normally pay when a deal is above it", async () => {
    const h = await house();
    await loyal(h);
    await new LastMinuteDeal({ host: h.host, room: h.king, night: tomorrow, price: 57 }).save();
    const saved: any = await ask(h, { room: h.king, name: "Mai Tran", phone: "408-555-0101", duration: 1 });
    // No deal is theirs, so the host is not told of one to charge.
    expect(saved.notes).toBe("");
    const text = (await next(h.key)).body.message;
    expect(text).not.toContain("Last-minute deal");
    expect(text).toContain("Loyalty discount = -$5");
    expect(text).toContain("To pay = $55");
  });

  it("gives a loyalty guest a deal that is lower, and the loyalty discount on the other night only", async () => {
    const h = await house();
    await loyal(h);
    await new LastMinuteDeal({ host: h.host, room: h.king, night: tomorrow, price: 50 }).save();
    await ask(h, { room: h.king, name: "Mai Tran", phone: "408-555-0101", duration: 2 });
    const text = (await next(h.key)).body.message;
    expect(text).toContain("* Last-minute deal: -$10");
    expect(text).toContain("Loyalty discount = -$5");
    expect(text).toContain("To pay = $105"); // $50 and $55
  });
});

describe("what is left to the host", () => {
  it("a room already taken stays a pending request, and nobody is texted", async () => {
    const h = await house();
    await ask(h, { room: h.king, phone: "408-555-0001" });
    const second: any = await ask(h, { room: h.king, phone: "408-555-0002", name: "Second Guest" });
    expect(second.status).toBe("pending");
    expect(await Guest.countDocuments({ host: h.host, name: "Second Guest" })).toBe(0);
  });

  it("a wish-list request (no nights) and a night in the past", async () => {
    const h = await house();
    expect((await ask(h, { room: h.king, duration: 0 })).status).toBe("pending");
    expect((await ask(h, { room: h.queen, date: addNights(today, -2), phone: "408-555-0003" })).status).toBe("pending");
  });

  it("everything, when switched off in the server's settings", async () => {
    const h = await house();
    process.env.AUTO_BOOK_REQUESTS = "off";
    expect((await ask(h, { room: h.king })).status).toBe("pending");
    expect(await Guest.countDocuments({ host: h.host })).toBe(0);
  });
});

describe("a cart of stays sent at once", () => {
  it("adds the guest once and confirms every stay in one text", async () => {
    const h = await house();
    const sent = await Promise.all([
      ask(h, { room: h.king, phone: "408-555-0188" }),
      ask(h, { room: h.queen, phone: "408-555-0188", date: addNights(today, 5), duration: 1 }),
    ]);
    expect(sent.map((r: any) => r.status)).toEqual(["confirmed", "confirmed"]);
    expect(await Guest.countDocuments({ host: h.host })).toBe(1);
    const all: any[] = await BookingRequest.find({ host: h.host }).lean();
    expect(new Set(all.map((r) => String(r.autoBook.guest))).size).toBe(1);

    await next(h.key); // one welcome
    const text = (await next(h.key)).body.message;
    expect(text).toContain("King");
    expect(text).toContain("Queen");
    expect(text).toContain("Total price = $230");
    expect((await next(h.key)).body.due).toBe(false);
  });
});
