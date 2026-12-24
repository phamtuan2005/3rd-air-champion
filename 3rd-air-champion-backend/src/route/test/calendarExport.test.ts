import express from "express";
import request from "supertest";
import { publicRouter, hostRouter } from "../calendarExportRoute";
import Host from "../../model/hostSchema";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { dayResolvers } from "../../graphql/resolvers/day";
import { addNights, houseToday } from "../../util/houseNights";
import { nightRuns } from "../../util/airbnbBlockFeed";

// Host, 2026-12-24: a stay the server booked never told the host to block it
// on AirBnB, "and it will cause double booking". AirBnB imports these
// calendars and blocks the nights itself.

let user: any = null;
const app = express();
app.use(express.json());
app.use("/calendar-export", publicRouter);
app.use((req: any, _res, next) => {
  if (user) req.user = user;
  next();
});
app.use("/calendar-export-host", hostRouter);

const day = (n: number) => addNights(houseToday(), n);
const ymd = (key: string) => key.replace(/-/g, "");

it("joins nights in a row into one stay, out the morning after", () => {
  expect(nightRuns(["2027-01-01", "2027-01-02", "2027-01-05"])).toEqual([
    { start: "2027-01-01", end: "2027-01-03" },
    { start: "2027-01-05", end: "2027-01-06" },
  ]);
});

// One house: the test database keeps one calendar day per date.
it("lists every night taken outside AirBnB, and only for the right secret", async () => {
  const host: any = await createMockHost(`calendar-export-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  const king: any = await new Room({ host: host._id, name: "King", price: 75, roomCode: "K" }).save();
  const queen: any = await new Room({ host: host._id, name: "Queen", price: 75, roomCode: "Q" }).save();
  const airbnb: any = await new Guest({ name: "AirBnB", phone: "4085550100", host: host._id }).save();
  const jane: any = await new Guest({ name: "Jane Roe", phone: "4085550101", host: host._id }).save();
  await Host.updateOne({ _id: host._id }, { $set: { calendar: calendar._id, airbnbGuestId: airbnb._id } });
  const book = (room: any, guest: any, from: number, duration: number, reserved = false) =>
    dayResolvers.Mutation.bookDays(null, {
      calendar: calendar._id, date: `${day(from)}T00:00:00`, guest: guest._id, isAirBnB: guest === airbnb,
      numberOfGuests: 1, room: room._id, duration, reserved,
    } as any);
  await book(king, jane, 3, 2, true); // on hold: not a vacancy
  await book(king, airbnb, 6, 2); // AirBnB's own: already on AirBnB
  await book(queen, jane, 3, 1);
  await dayResolvers.Mutation.blockRoom(null, { calendar: calendar._id, room: king._id, date: `${day(9)}T00:00:00`, duration: 1 } as any);

  user = { hostId: String(host._id), role: "host" };
  const { rooms } = (await request(app).get("/calendar-export-host")).body;
  expect(rooms.map((r: any) => r.room)).toEqual(["King", "Queen"]);
  // The same addresses every time: AirBnB keeps the one it was given.
  expect((await request(app).get("/calendar-export-host")).body.rooms).toEqual(rooms);
  const path = (url: string) => new URL(url).pathname.replace(/^\/api/, "");

  const res = await request(app).get(path(rooms[0].url));
  expect(res.status).toBe(200);
  expect(res.headers["content-type"]).toContain("text/calendar");
  expect(res.headers["cache-control"]).toBe("no-store");
  const starts = [...res.text.matchAll(/DTSTART;VALUE=DATE:(\d+)\r\nDTEND;VALUE=DATE:(\d+)/g)].map((m) => [m[1], m[2]]);
  expect(starts).toEqual([
    [ymd(day(3)), ymd(day(5))],
    [ymd(day(9)), ymd(day(10))],
  ]);
  expect(res.text).not.toContain("Jane");

  const other = await request(app).get(path(rooms[0].url).replace(/\/[a-f0-9]{48}\//, `/${"0".repeat(48)}/`));
  expect(other.status).toBe(404);

  // Tonight or tomorrow: AirBnB may not have read it yet, so the box is empty
  // until the host taps Refresh on AirBnB and ticks it.
  const rows = async () =>
    Object.fromEntries(((await request(app).get("/calendar-export-host")).body.rooms as any[]).map((r) => [r.room, r]));
  expect((await rows()).Queen).toMatchObject({ soon: false, refreshed: false });
  await book(queen, jane, 1, 1);
  expect((await rows()).Queen).toMatchObject({ soon: true, refreshed: false });
  expect((await request(app).post(`/calendar-export-host/${queen._id}/refreshed`)).status).toBe(200);
  expect((await rows()).Queen).toMatchObject({ soon: true, refreshed: true });
  // Another booking for tonight: AirBnB has to read again.
  await book(queen, jane, 0, 1);
  expect((await rows()).Queen).toMatchObject({ soon: true, refreshed: false });
  expect((await rows()).King).toMatchObject({ soon: false });

  user = { hostId: String(host._id), role: "guest" };
  expect((await request(app).get("/calendar-export-host")).status).toBe(403);
});
