import express from "express";
import request from "supertest";
import { phoneRouter, hostRouter, resetPhoneMisses } from "../reminderPhoneRoute";
import AirbnbText from "../../model/airbnbTextSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { SYNC_AFTER_MS, setTextSyncRunner } from "../../util/airbnbTextSync";

// Host, 2026-12-23: AirBnB texts the phone when a guest books; the phone passes
// it on and TiMag syncs then, not at the next half hour.

let user: any = null;
const app = express();
app.use(express.json());
app.use("/reminder-phone", phoneRouter);
app.use((req: any, _res, next) => {
  if (user) req.user = user;
  next();
});
app.use("/reminder-phone-host", hostRouter);

let seq = 0;
const house = async () => {
  seq += 1;
  const host: any = await createMockHost(`airbnb-texts-${seq}-${Date.now()}@example.com`);
  user = { hostId: String(host._id), role: "host" };
  const key = (await request(app).post("/reminder-phone-host/key").send({ confirm: true })).body.key as string;
  return { host: String(host._id), key };
};
const send = (key: string, body: string) =>
  request(app).post("/reminder-phone/airbnb").set("Authorization", `Bearer ${key}`).set("Content-Type", "text/plain").send(body);

const BOOKED = "Airbnb: Reservation confirmed. Sam Lee arrives Jan 4 at King room.";
let runs: string[];

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  resetPhoneMisses();
  runs = [];
  setTextSyncRunner(async (id) => { runs.push(id); });
});
afterEach(() => {
  setTextSyncRunner(null);
  jest.useRealTimers();
});

it("keeps the text and syncs now, then twice more for a late calendar", async () => {
  const h = await house();
  expect((await send(h.key, BOOKED)).body).toEqual({ saved: true, syncing: true });
  expect(await AirbnbText.countDocuments({ host: h.host })).toBe(1);
  await jest.advanceTimersByTimeAsync(0);
  expect(runs).toEqual([h.host]);
  await jest.advanceTimersByTimeAsync(SYNC_AFTER_MS[SYNC_AFTER_MS.length - 1]);
  expect(runs).toEqual([h.host, h.host, h.host]);
});

it("shares the runs between texts that come close together", async () => {
  const h = await house();
  await send(h.key, BOOKED);
  await send(h.key, "Airbnb: Sam Lee sent you a message.");
  await jest.advanceTimersByTimeAsync(SYNC_AFTER_MS[SYNC_AFTER_MS.length - 1]);
  expect(runs).toHaveLength(SYNC_AFTER_MS.length);
  expect(await AirbnbText.countDocuments({ host: h.host })).toBe(2);
  // Once those are done, the next booking starts its own.
  await send(h.key, BOOKED);
  await jest.advanceTimersByTimeAsync(0);
  expect(runs).toHaveLength(SYNC_AFTER_MS.length + 1);
});

it("keeps no sign-in code and no text that is not AirBnB's", async () => {
  const h = await house();
  for (const body of ["Your Airbnb verification code is 123456.", 'BofA: Jane Roe sent you $75.00 for "TT".', ""]) {
    expect((await send(h.key, body)).body).toEqual({ saved: false, syncing: false });
  }
  await jest.advanceTimersByTimeAsync(SYNC_AFTER_MS[SYNC_AFTER_MS.length - 1]);
  expect(runs).toEqual([]);
  expect(await AirbnbText.countDocuments({ host: h.host })).toBe(0);
});

it("answers a wrong key with nothing", async () => {
  await house();
  expect((await send("ttr_" + "A".repeat(43), BOOKED)).status).toBe(401);
  expect((await request(app).post("/reminder-phone/airbnb").send(BOOKED)).status).toBe(401);
  await jest.advanceTimersByTimeAsync(0);
  expect(runs).toEqual([]);
});

// One that came nine minutes into another's ten got a single look, a minute
// after it arrived, before AirBnB's calendar could have it.
it("gives a late text its own full ten minutes", async () => {
  const h = await house();
  await send(h.key, BOOKED);
  await jest.advanceTimersByTimeAsync(9 * 60 * 1000);
  expect(runs).toHaveLength(2);
  await send(h.key, "Airbnb: Sam Lee sent you a message.");
  await jest.advanceTimersByTimeAsync(0);
  expect(runs).toHaveLength(3);
  await jest.advanceTimersByTimeAsync(9 * 60 * 1000);
  expect(runs).toHaveLength(4);
  await jest.advanceTimersByTimeAsync(60 * 1000);
  expect(runs).toHaveLength(5);
});
