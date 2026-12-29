import express from "express";
import request from "supertest";
import { phoneRouter, hostRouter, resetPhoneMisses, setPhoneClock } from "../reminderPhoneRoute";
import bookingRequestRoute from "../bookingRequestRoute";
import Host from "../../model/hostSchema";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { hostResolvers } from "../../graphql/resolvers/host";
import { createBookingRequest } from "../../util/createBookingRequest";
import { addNights, houseToday } from "../../util/houseNights";
import { payNote } from "../../shared/generated/util/payWays";

// Host, 2026-12-29: tell the guest how to pay in the confirmation, and give
// them a Pay button on TiBook. What is pinned: the text, the button and the
// payment that comes back all agree on one amount.

let user: any = null;
const app = express();
app.use(express.json());
app.use("/reminder-phone", phoneRouter);
app.use("/booking-request", bookingRequestRoute);
app.use((req: any, _res, next) => {
  if (user) req.user = user;
  next();
});
app.use("/reminder-phone-host", hostRouter);

const arrival = addNights(houseToday(), 12);
let seq = 0;
const house = async (venmo: object = { venmoUsername: "TT-House", venmoQr: "/uploads/rooms/venmo/qr.png" }) => {
  seq += 1;
  const host: any = await createMockHost(`how-to-pay-${seq}-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  await Host.updateOne({ _id: host._id }, { $set: { calendar: calendar._id, phone: "408-555-0100", ...venmo } });
  const queen: any = await new Room({ host: host._id, name: "Queen", price: 70, roomCode: "Q1" }).save();
  await new Guest({
    name: "Mai Tran", phone: "(408) 555-0101", host: host._id, numberOfGuests: 1,
    pricing: [{ room: queen._id, price: 60 }], loyaltyDiscountPerNight: 5, credits: [{ amount: 20, givenOn: houseToday() }],
  }).save();
  user = { hostId: String(host._id), role: "host" };
  const key = (await request(app).post("/reminder-phone-host/key").send({ confirm: true })).body.key as string;
  user = null;
  return { host: String(host._id), queen: String(queen._id), key };
};
const book = (h: { host: string; queen: string }) =>
  createBookingRequest({ host: h.host, guestName: "Mai", guestPhone: "408 555 0101", date: arrival, room: h.queen, duration: 3, numberOfGuests: 1 });
const next = async (key: string) => (await request(app).post("/reminder-phone/next").set("Authorization", `Bearer ${key}`)).body;
const toPay = async (host: string, phone: string) => (await request(app).post("/booking-request/to-pay").send({ hostId: host, phone })).body;

beforeEach(() => {
  resetPhoneMisses();
  setPhoneClock(() => new Date(Date.now() + 10_000));
  delete process.env.AUTO_BOOK_REQUESTS;
});

it("texts how to pay, asks for the same amount on TiBook, and that payment confirms itself", async () => {
  const h = await house();
  await book(h);
  const { message } = await next(h.key);
  expect(message).toContain("To pay = $145\n\nTwo ways to pay:\n* Zelle to (408) 555-0100");
  expect(message).toMatch(/\* Venmo to @TT-House, QR code here: https:\/\/\S+\/book\?pay\n/);

  // $180, less $15 loyalty, less the $20 credit the server took off when it
  // booked: the guest's rate alone would have said $165 here.
  const asked = await toPay(h.host, "+1 408-555-0101");
  expect(asked).toMatchObject({ total: 145, credit: 20, received: 0, zellePhone: "408-555-0100", venmoUsername: "TT-House", venmoQr: "/uploads/rooms/venmo/qr.png", checkIns: [arrival] });

  const paid = await request(app).post("/reminder-phone/payment").set("Authorization", `Bearer ${h.key}`).set("Content-Type", "text/plain")
    .send(`Mai Tran paid you $${asked.total}.00 ${payNote(asked.checkIns)}\n@@app\n@@title \n@@text \n@@big `);
  expect(paid.body).toEqual({ saved: true, confirmed: true });
  expect(await toPay(h.host, "408-555-0101")).toBeNull();
});

it("says only Zelle until the host adds a Venmo", async () => {
  const h = await house({});
  await book(h);
  const { message } = await next(h.key);
  expect(message).toContain("How to pay:\n* Zelle to (408) 555-0100");
  expect(message).not.toContain("Venmo");
});

it("tells nobody else: not a number with nothing held, nor a piece of one", async () => {
  const h = await house();
  expect(await toPay(h.host, "408-555-0101")).toBeNull(); // on the guest list, nothing held
  await book(h);
  expect(await toPay(h.host, "408-555-0199")).toBeNull();
  expect(await toPay(h.host, "5550101")).toBeNull();
  expect(await toPay("not-a-house", "408-555-0101")).toBeNull();
});

it("saves only a Venmo name and an uploaded picture", async () => {
  const h = await house({});
  const save = (more: object) => (hostResolvers.Mutation.updateHost as any)(null, { _id: h.host, ...more });
  expect(await save({ venmoUsername: "https://venmo.com/u/TT-House", venmoQr: "/uploads/rooms/venmo/my_qr-1.png" })).toMatchObject({ venmoUsername: "TT-House", venmoQr: "/uploads/rooms/venmo/my_qr-1.png" });
  await expect(save({ venmoUsername: "tt house" })).rejects.toThrow("Venmo name");
  await expect(save({ venmoQr: "https://evil.example/qr.png" })).rejects.toThrow("picture");
  await expect(save({ venmoQr: "/uploads/../secret" })).rejects.toThrow("picture");
  expect(await save({ venmoUsername: "", venmoQr: "" })).toMatchObject({ venmoUsername: "", venmoQr: "" });
});
