import express from "express";
import request from "supertest";
import { phoneRouter, hostRouter, resetPhoneMisses, setPhoneClock } from "../reminderPhoneRoute";
import guestAppMessageRoute from "../guestAppMessageRoute";
import Host from "../../model/hostSchema";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import BookingRequest from "../../model/bookingRequestSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { cleanMessagingApp, createBookingRequest } from "../../util/createBookingRequest";
import { addNights, houseToday } from "../../util/houseNights";

// Host, 2026-12-19: a text to an international guest is a "big problem", so
// TiBook's form asks which chat app they are also on (WhatsApp, Zalo, WeChat,
// Messenger). The phone still texts; TiMag offers the same words for that app.
// Pinned: what is stored from the public form, that TiMag gets the very words
// the phone texts, and that asking for them never uses up a text.

let user: any = null;
const app = express();
app.use(express.json());
app.use("/reminder-phone", phoneRouter);
app.use((req: any, _res, next) => {
  if (user) req.user = user;
  next();
});
app.use("/reminder-phone-host", hostRouter);
app.use("/guest-app-message", guestAppMessageRoute);

const tomorrow = addNights(houseToday(), 1);

let seq = 0;
const house = async () => {
  seq += 1;
  const host: any = await createMockHost(`app-msg-${seq}-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  await Host.updateOne({ _id: host._id }, { $set: { calendar: calendar._id } });
  const king: any = await new Room({ host: host._id, name: "King", price: 80, roomCode: "K1" }).save();
  const hostUser = { hostId: String(host._id), role: "host" };
  user = hostUser;
  const key = (await request(app).post("/reminder-phone-host/key").send({ confirm: true })).body.key as string;
  user = null;
  return { host: String(host._id), king: String(king._id), key, hostUser };
};

beforeEach(() => {
  resetPhoneMisses();
  setPhoneClock(() => new Date(Date.now() + 10_000));
  user = null;
  delete process.env.AUTO_BOOK_REQUESTS;
});

describe("cleanMessagingApp", () => {
  it("keeps an offered app, and an ID only where the app needs one", () => {
    expect(cleanMessagingApp("whatsapp", "ignored")).toEqual({ messagingApp: "whatsapp", messagingId: "" });
    expect(cleanMessagingApp("Zalo", "")).toEqual({ messagingApp: "zalo", messagingId: "" });
    expect(cleanMessagingApp("wechat", "  lan_pham88 ")).toEqual({ messagingApp: "wechat", messagingId: "lan_pham88" });
    expect(cleanMessagingApp("messenger", "@lan.pham")).toEqual({ messagingApp: "messenger", messagingId: "lan.pham" });
  });

  it("drops an app the form does not offer rather than refusing the booking", () => {
    expect(cleanMessagingApp("telegram", "x")).toEqual({ messagingApp: "", messagingId: "" });
    expect(cleanMessagingApp(undefined, undefined)).toEqual({ messagingApp: "", messagingId: "" });
    expect(cleanMessagingApp({ $ne: "" }, "x")).toEqual({ messagingApp: "", messagingId: "" });
  });

  it("caps an ID from the public form", () => {
    expect(cleanMessagingApp("wechat", "a".repeat(500)).messagingId).toHaveLength(64);
  });
});

describe("the welcome and confirmation for the guest's chat app", () => {
  it("is stored with the request and gives TiMag the words the phone texts, without using them up", async () => {
    const h = await house();
    const saved: any = await createBookingRequest({
      host: h.host,
      guestName: "Lan Pham",
      guestPhone: "+84 90 123 4567",
      date: tomorrow,
      room: h.king,
      duration: 2,
      numberOfGuests: 1,
      messagingApp: "zalo",
    });
    const row: any = await BookingRequest.findById(saved._id).lean();
    expect(row).toMatchObject({ messagingApp: "zalo", messagingId: "" });

    user = h.hostUser;
    const forApp = (await request(app).get(`/guest-app-message/${saved._id}`)).body.message as string;
    expect(forApp).toContain("Thank you for booking your first stay with us");
    expect(forApp).toContain("2 nights, King, $80 * 2 = $160");

    // The phone still texts both, as if TiMag had never asked.
    const welcome = (await request(app).post("/reminder-phone/next").set("Authorization", `Bearer ${h.key}`)).body;
    const confirmation = (await request(app).post("/reminder-phone/next").set("Authorization", `Bearer ${h.key}`)).body;
    expect(welcome.phone).toBe("+84901234567");
    expect(forApp).toBe(`${welcome.message}\n\n${confirmation.message}`);
  });

  it("is nothing for a request the server did not book", async () => {
    const h = await house();
    const pending: any = await new BookingRequest({
      host: h.host, guestName: "Bo", guestPhone: "4085550100", date: tomorrow, room: h.king,
      duration: 1, numberOfGuests: 1, status: "pending",
    }).save();
    user = h.hostUser;
    expect((await request(app).get(`/guest-app-message/${pending._id}`)).body).toEqual({ message: null });
  });

  it("never reads another house's request, and turns TiBook's own login away", async () => {
    const a = await house();
    const b = await house();
    const saved: any = await createBookingRequest({
      host: a.host, guestName: "Lan", guestPhone: "+84 90 123 4567", date: tomorrow, room: a.king,
      duration: 1, numberOfGuests: 1, messagingApp: "whatsapp",
    });
    user = b.hostUser;
    expect((await request(app).get(`/guest-app-message/${saved._id}`)).body).toEqual({ message: null });
    user = { hostId: a.host, role: "TiBook" };
    expect((await request(app).get(`/guest-app-message/${saved._id}`)).status).toBe(403);
  });
});
