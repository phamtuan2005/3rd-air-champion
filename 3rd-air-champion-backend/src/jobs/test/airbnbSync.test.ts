import axios from "axios";
import request from "supertest";
import Calendar from "../../model/calendarSchema";
import Charge from "../../model/chargeSchema";
import CancelledStay from "../../model/cancelledStaySchema";
import Day from "../../model/daySchema";
import Guest from "../../model/guestSchema";
import Host from "../../model/hostSchema";
import Room from "../../model/roomSchema";
import AirbnbText from "../../model/airbnbTextSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { createApp } from "../../test/util/testServer";
import { readAirbnbAlert } from "../../util/airbnbAlertText";
import { putStayBack, saveAlert } from "../../util/airbnbAlerts";
import { addNights, houseToday, keyOf } from "../../util/houseNights";

// The sync and AirBnB's cancellation alerts together (host, 2026-12-30). The
// calendar went on listing Kain's stay after AirBnB had said it was cancelled,
// and the sync puts back whatever that calendar lists.

jest.mock("axios", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));
// The sync talks to its own server's GraphQL; here that server is in the test.
let app: any;
jest.mock("../../route/util/sendToGraphQL", () => ({
  sendGraphQLRequest: async (query: string, variables: object) => (await request(app).post("/graphql").send({ query, variables })).body,
}));

import { runAirbnbSync } from "../airbnbSync";

const arrival = addNights(houseToday(), 10);
const other = addNights(houseToday(), 20);
interface Event { code: string; from: string; nights: number }
let feed: Event[] = [];
const ics = () =>
  ["BEGIN:VCALENDAR", ...feed.flatMap((e) => [
    "BEGIN:VEVENT",
    `DTSTART;VALUE=DATE:${e.from.replace(/-/g, "")}`,
    `DTEND;VALUE=DATE:${addNights(e.from, e.nights).replace(/-/g, "")}`,
    `UID:${e.code}@airbnb.com`,
    "SUMMARY:Reserved",
    `DESCRIPTION:Reservation URL: https://www.airbnb.com/hosting/reservations/details/${e.code}\\nPhone Number (Last 4 Digits): 2275`,
    "END:VEVENT",
  ]), "END:VCALENDAR"].join("\r\n");

const KAIN: Event = { code: "HMKAIN1111", from: arrival, nights: 2 };
const LEE: Event = { code: "HMLEES2222", from: other, nights: 1 };

const house = async () => {
  app = app ?? (await createApp());
  const host: any = await createMockHost(`sync-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  const room = String((await new Room({ host: host._id, name: "Chill", price: 75, roomCode: "Chill" }).save())._id);
  const airbnb = String((await new Guest({ name: "AirBnB", phone: "4085550100", host: host._id }).save())._id);
  await Host.updateOne({ _id: host._id }, { $set: { calendar: calendar._id, airbnbGuestId: airbnb } });
  const sync = () => runAirbnbSync({ calendar: String(calendar._id), guest: airbnb, data: [{ room, link: "https://example.com/chill.ics" }] });
  const stays = async () =>
    ((await Day.find({ calendar: calendar._id }).sort({ date: 1 }).lean()) as any[]).flatMap((d) => d.bookings.map(() => keyOf(d.date)));
  return { id: host._id, calendar: calendar._id, sync, stays };
};
/** What the host typed onto Kain's stay. */
const named = (calendar: any) =>
  Day.updateMany(
    { calendar, "bookings.description": /HMKAIN1111/ },
    { $set: { "bookings.$[b].alias": "Kain", "bookings.$[b].airbnbPrice": 147.02 } },
    { arrayFilters: [{ "b.description": /HMKAIN1111/ }] },
  );
const cancel = async (hostId: any) => {
  await new Promise((r) => setTimeout(r, 5));
  const day = (key: string) => new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const text = `Airbnb app\n@@title Kain canceled\n@@text They were scheduled for ${day(arrival)} – ${day(addNights(arrival, 2))} at Quiet queen • Backyard view • Stay with a PhD.\n@@big \n@@lines \n@@sub `;
  await saveAlert(hostId, text, readAirbnbAlert(text, houseToday(), true));
  return (await AirbnbText.findOne({ host: hostId, kind: "cancelled" }).lean()) as any;
};

beforeEach(() => {
  (axios.get as jest.Mock).mockImplementation(async () => ({ data: ics() }));
});

describe("the sync and a cancelled stay", () => {
  it("does not bring it back while AirBnB's calendar still lists it", async () => {
    const h = await house();
    feed = [KAIN, LEE];
    await h.sync();
    expect(await h.stays()).toEqual([arrival, addNights(arrival, 1), other]);
    await named(h.calendar);
    await cancel(h.id);
    expect(await h.stays()).toEqual([other]);
    await h.sync();
    expect(await h.stays()).toEqual([other]);
    expect((await CancelledStay.findOne({ code: "HMKAIN1111" }).lean())?.listedAt).toBeTruthy();
  });

  it("still enters the next guest on the same nights", async () => {
    const h = await house();
    feed = [KAIN, LEE];
    await h.sync();
    await named(h.calendar);
    await cancel(h.id);
    feed = [{ code: "HMNEXT3333", from: arrival, nights: 2 }, LEE];
    await h.sync();
    expect(await h.stays()).toEqual([arrival, addNights(arrival, 1), other]);
  });

  it("keeps the stay the host put back, once", async () => {
    const h = await house();
    feed = [KAIN, LEE];
    await h.sync();
    await named(h.calendar);
    const alert = await cancel(h.id);
    await putStayBack(await Host.findById(h.id).lean(), String(alert._id));
    await h.sync();
    expect(await h.stays()).toEqual([arrival, addNights(arrival, 1), other]);
  });

  it("keeps the payout of a stay it takes off itself, for the alert that comes after", async () => {
    const h = await house();
    feed = [KAIN, LEE];
    await h.sync();
    await named(h.calendar);
    feed = [LEE];
    await h.sync();
    expect(await h.stays()).toEqual([other]);
    const alert = await cancel(h.id);
    expect(alert).toMatchObject({ state: "done", hasFee: true });
    expect((await Charge.findById(alert._id).lean())?.amount).toBe(147.02);
    expect((await CancelledStay.findById(alert.stay).lean())?.payout).toBe(147.02);
  });

  it("does not take a change of dates for a cancellation", async () => {
    const h = await house();
    feed = [KAIN, LEE];
    await h.sync();
    await named(h.calendar);
    feed = [{ ...KAIN, from: addNights(arrival, 1) }, LEE];
    await h.sync();
    expect(await h.stays()).toEqual([addNights(arrival, 1), addNights(arrival, 2), other]);
    expect(await CancelledStay.countDocuments({ calendar: h.calendar })).toBe(0);
  });
});
