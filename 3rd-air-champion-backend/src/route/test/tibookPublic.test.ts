import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import publicApiRoute from "../publicApiRoute";
import roomPagesRoute, { guidePagesRouter } from "../roomPagesRoute";
import { resetAssistantState } from "../assistantRoute";
import Host from "../../model/hostSchema";
import Room from "../../model/roomSchema";
import Day from "../../model/daySchema";
import Guest from "../../model/guestSchema";
import BookingRequest from "../../model/bookingRequestSchema";
import TTReviewEntry from "../../model/ttReviewEntrySchema";
import { GUIDE_PAGES } from "../../shared/generated/util/tibookSite";
import { createMockHost } from "../../model/test/util/mockHost";
import { addNights, houseToday } from "../../util/houseNights";

// TiBook as a guest's assistant or a search engine finds it (Anh-Tuan,
// 2026-12-17): the public JSON API (route/publicApiRoute) and the public room
// pages (route/roomPagesRoute). The promises, as for the connector they are
// built on: nothing a stranger may not see; the same availability as the
// calendar; a booking REQUEST only, sent only with a confirmation that came
// with the read-back; and a cancellation deadline an agent can compare.

const app = express();
app.use(express.json());
app.use("/api/public/v1", publicApiRoute);
// Before the room pages, as in server.ts: their /:slug would claim these.
app.use(guidePagesRouter);
app.use("/rooms", roomPagesRoute);

const KING_LISTING = "https://www.airbnb.com/rooms/1586635483950294231";
const CHILL_LISTING = "https://www.airbnb.com/rooms/1400962263132112124";
const ORIGIN = "https://tibook.test";

const today = houseToday();
const night = (n: number) => addNights(today, n);
const at = (key: string) => new Date(`${key}T00:00:00Z`);
const SECRETS = /1224#|0205#|9999#|Lockbox|Secret Lane|Private Person|Held Guest|4085550000|4085551111/;

const setup = async () => {
  const host = await createMockHost(`public-${new mongoose.Types.ObjectId()}@example.com`);
  const calendar = new mongoose.Types.ObjectId();
  await Host.updateOne(
    { _id: host._id },
    {
      calendar,
      name: "Anh-Tuan Pham",
      doorCode: "9999#",
      airbnbAddress: "1 Secret Lane",
      cancellationFullRefundDays: 7,
      cancellationHalfRefundDays: 3,
      airbnbRating: 4.9,
      airbnbReviewCount: 120,
    },
  );
  const king = await Room.create({
    host: host._id,
    name: "King",
    price: 75,
    roomCode: "1224#",
    airbnbUrl: KING_LISTING,
    checkInInstructions: "Lockbox behind the gate",
  });
  const chill = await Room.create({ host: host._id, name: "Chill", price: 60, roomCode: "0205#", airbnbUrl: CHILL_LISTING });
  await Room.create({ host: host._id, name: "Retired", price: 50, active: false });
  process.env.TIBOOK_HOST_ID = String(host._id);
  return { host, calendar, king, chill };
};

/** Night 3: King booked by a stranger. Night 4: King blocked. Night 5: Chill held. */
const fillCalendar = async (s: Awaited<ReturnType<typeof setup>>) => {
  const stranger = await Guest.create({ host: s.host._id, name: "Private Person", phone: "4085550000" });
  await Day.create({ calendar: s.calendar, date: at(night(3)), bookings: [{ room: s.king._id, guest: stranger._id }] });
  await Day.create({ calendar: s.calendar, date: at(night(4)), blockedRooms: [s.king._id] });
  await BookingRequest.create({
    host: s.host._id,
    guestName: "Held Guest",
    guestPhone: "4085551111",
    date: at(night(5)),
    room: s.chill._id,
    duration: 1,
    numberOfGuests: 1,
    status: "reserved",
  });
};

beforeAll(() => {
  process.env.TIBOOK_PUBLIC_ORIGIN = ORIGIN;
});
beforeEach(() => resetAssistantState());
afterAll(() => {
  delete process.env.TIBOOK_HOST_ID;
  delete process.env.TIBOOK_PUBLIC_ORIGIN;
});

describe("the public API", () => {
  it("can be read from any web origin, with no sign-in", async () => {
    await setup();
    const pre = await request(app).options("/api/public/v1/availability").set("Origin", "https://some-agent.example");
    expect(pre.status).toBe(204);
    expect(pre.headers["access-control-allow-origin"]).toBe("*");
    const res = await request(app).get("/api/public/v1/rooms").set("Origin", "https://some-agent.example");
    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe("*");
  });

  it("describes itself in OpenAPI, at the house's own address", async () => {
    const res = await request(app).get("/api/public/v1/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.1.0");
    expect(res.body.servers[0].url).toBe(`${ORIGIN}/api/public/v1`);
    expect(Object.keys(res.body.paths)).toEqual(
      expect.arrayContaining(["/rooms", "/availability", "/house", "/booking-requests/prepare", "/booking-requests/send"]),
    );
    expect(res.body.info.description).toContain("Only after the guest says yes");
  });

  it("lists the active rooms with their public pages, and no door code", async () => {
    await setup();
    const res = await request(app).get("/api/public/v1/rooms");
    expect(res.body.rooms.map((r: any) => r.name).sort()).toEqual(["Chill", "King"]);
    expect(res.body.rooms.find((r: any) => r.name === "King")).toMatchObject({
      slug: "king",
      page_url: `${ORIGIN}/rooms/king`,
      max_guests: 3,
    });
    expect(JSON.stringify(res.body)).not.toMatch(SECRETS);
    expect((await request(app).get("/api/public/v1/rooms/king")).body.name).toBe("King");
    expect((await request(app).get("/api/public/v1/rooms/penthouse")).status).toBe(404);
  });

  it("answers availability as the calendar does, with prices and the cancellation deadline as a date", async () => {
    const s = await setup();
    await fillCalendar(s);
    const taken = await request(app).get("/api/public/v1/availability").query({ check_in: night(3), check_out: night(6) });
    expect(taken.status).toBe(200);
    expect(taken.body.free_for_the_whole_stay).toEqual([]);
    expect(taken.body.free_for_some_nights).toEqual(
      expect.arrayContaining([
        { room: "King", free_nights: [night(5)] },
        { room: "Chill", free_nights: [night(3), night(4)] },
      ]),
    );
    expect(JSON.stringify(taken.body)).not.toMatch(SECRETS);

    const open = await request(app).get("/api/public/v1/availability").query({ check_in: night(30), check_out: night(33), guests: 3 });
    expect(open.headers["cache-control"]).toBe("no-store");
    const king = open.body.free_for_the_whole_stay[0];
    expect(king).toMatchObject({
      room: "King",
      page_url: `${ORIGIN}/rooms/king`,
      price: { currency: "USD", per_night: { min: 75, max: 75 }, whole_stay: { min: 225, max: 225, nights: 3 } },
    });
    expect(open.body.cancellation).toMatchObject({
      full_refund_until: night(23),
      half_refund_until: night(27),
      refund_if_cancelled_today: "full",
      time_zone: "America/Los_Angeles",
    });
    expect(open.body.cancellation.full_refund_until_time).toMatch(new RegExp(`^${night(23)}T23:59:59-0[78]:00$`));
  });

  it("refuses a vague or missing stay in words an agent can act on", async () => {
    await setup();
    const missing = await request(app).get("/api/public/v1/availability");
    expect(missing.status).toBe(400);
    expect(missing.body.error).toContain("yyyy-MM-dd");
    const vague = await request(app).get("/api/public/v1/availability").query({ check_in: "next friday", check_out: night(3) });
    expect(vague.status).toBe(400);
    expect(vague.body.error).toContain("yyyy-MM-dd");
  });

  it("sends a booking REQUEST only with the confirmation that came with the read-back", async () => {
    const s = await setup();
    const stay = { room: "King", check_in: night(10), check_out: night(12), guests: 2, guest_name: "Mai Tran", guest_phone: "(408) 555-0123" };
    const prep = await request(app).post("/api/public/v1/booking-requests/prepare").send(stay);
    expect(prep.status).toBe(200);
    expect(prep.body.read_back[0]).toContain("King · 2 nights");
    // The read-back names the date the guest can cancel by, not "7 days before".
    expect(prep.body.read_back.join("\n")).toContain("Free cancellation until 11:59 PM Pacific time on");
    expect(prep.body.cancellation.full_refund_until).toBe(night(3));
    // Told the next step as an endpoint, not as the connector's tool name.
    expect(prep.body.next).toContain("POST /booking-requests/send");
    expect(prep.body.next).not.toContain("send_booking_request");
    expect(await BookingRequest.countDocuments({ host: s.host._id })).toBe(0);

    const forged = await request(app).post("/api/public/v1/booking-requests/send").send({ confirmation_id: "made-up" });
    expect(forged.status).toBe(400);

    const sent = await request(app).post("/api/public/v1/booking-requests/send").send({ confirmation_id: prep.body.confirmation_id });
    expect(sent.status).toBe(200);
    expect(sent.body.sent).toBe(true);
    expect(sent.body.booked).toBe(true);
    const saved: any = await BookingRequest.findOne({ host: s.host._id }).lean();
    // "confirmed": the room is free, so the server books it as it arrives
    // (util/autoBookRequest, 2026-12-17). It used to wait "pending" for the host.
    expect(saved).toMatchObject({ guestName: "Mai Tran", duration: 2, status: "confirmed", source: "assistant" });
  });

  it("says plainly when the house is not set up", async () => {
    await setup();
    delete process.env.TIBOOK_HOST_ID;
    const res = await request(app).get("/api/public/v1/rooms");
    expect(res.status).toBe(503);
    expect(res.body.error).toContain("not set up");
  });
});

describe("the public room pages", () => {
  it("serve a room as a page a search engine can read, with the deadline as a date", async () => {
    await setup();
    const res = await request(app).get("/rooms/king");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.text).toContain("<title>King at TT House · Private room · own bathroom · TiBook</title>");
    expect(res.text).toContain(`<link rel="canonical" href="${ORIGIN}/rooms/king" />`);
    expect(res.text).toContain("$75/night");
    expect(res.text).not.toContain("$75–$85");
    expect(res.text).toContain("Free cancellation until 11:59 PM Pacific time on");
    expect(res.text).toContain('"@type":"HotelRoom"');
    expect(res.text).not.toMatch(SECRETS);
  });

  it("list every active room to compare", async () => {
    await setup();
    const res = await request(app).get("/rooms");
    expect(res.status).toBe(200);
    expect(res.text).toContain(`href="${ORIGIN}/rooms/king"`);
    expect(res.text).toContain(`href="${ORIGIN}/rooms/chill"`);
    expect(res.text).not.toContain("Retired");
  });

  it("answer dates as the calendar does, without saying who has a night", async () => {
    const s = await setup();
    await fillCalendar(s);
    const res = await request(app).get("/rooms/king").query({ check_in: night(3), check_out: night(5) });
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.text).toContain("King is taken on");
    expect(res.text).toContain('name="robots" content="noindex');
    expect(res.text).not.toMatch(SECRETS);
  });

  it("speak the language the address asks for", async () => {
    await setup();
    const res = await request(app).get("/rooms/king").query({ lang: "de" });
    expect(res.text).toContain('<html lang="de"');
    expect(res.text).toContain(`<link rel="canonical" href="${ORIGIN}/rooms/king?lang=de" />`);
  });

  it("answer a room that does not exist with the rooms that do, and a 404", async () => {
    await setup();
    const res = await request(app).get("/rooms/penthouse");
    expect(res.status).toBe(404);
    expect(res.text).toContain(`href="${ORIGIN}/rooms/king"`);
    expect(res.text).toContain("noindex");
  });
});

describe("the public guide pages", () => {
  // Anh-Tuan's spec, 2026-12-29: five pages for a guest who has not heard of
  // the house, one of them two folders deep, where the room pages' /:slug
  // would not have reached it.
  it.each(GUIDE_PAGES.map((g) => g.path))("serve %s with the trust facts, the live price and nothing private", async (path) => {
    await setup();
    const res = await request(app).get(path);
    expect(res.status).toBe(200);
    expect(res.text).toContain(`<link rel="canonical" href="${ORIGIN}${path}" />`);
    expect(res.text).toContain('<section class="trust"');
    expect(res.text).toContain("$75");
    expect(res.text).not.toContain("$75–$85");
    expect(res.text).toContain('"@type":"FAQPage"');
    expect(res.text).not.toMatch(SECRETS);
  });

  it("serve the Chinese page in Chinese with no ?lang= behind it", async () => {
    await setup();
    const res = await request(app).get("/rooms/zh/milpitas-minsu");
    expect(res.text).toContain('<html lang="zh-Hans">');
    expect(res.text).toContain("可免费取消");
  });
});

describe("the rating", () => {
  // The banner counted 500 reviews while these said 428, the number last typed
  // (2026-12-29).
  it("is counted from the reviews on record, on the pages and in the API, over what was typed", async () => {
    const s = await setup();
    expect((await request(app).get("/api/public/v1/house")).body.airbnb_rating).toEqual({ stars: 4.9, reviews: 120 });
    for (const [i, stars] of [5, 4].entries())
      await TTReviewEntry.create({ host: s.host._id, room: s.king._id, stars, text: `review ${i}`, hash: `${s.host._id}-${i}` });
    expect((await request(app).get("/api/public/v1/house")).body.airbnb_rating).toEqual({ stars: 4.5, reviews: 2 });
    const page = await request(app).get("/rooms/king");
    expect(page.text).toContain('"ratingValue":4.5,"reviewCount":2');
  });
});
