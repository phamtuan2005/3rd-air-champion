import express from "express";
import request from "supertest";
import guestRoute from "../guestRoute";
import Guest from "../../model/guestSchema";
import Day from "../../model/daySchema";
import { createMockHost } from "../../model/test/util/mockHost";

// A guest's credit (host, 2026-12-05): Alaa was owed $25 for being moved from
// King and Queen to Chill. It is the GUEST's — the first version wrote it onto
// his next stay, which was one he had already settled — and the host sets it,
// fixes a typo in it, and removes it once used or entered by mistake.

let hostId = "";
const otherHost = async () => String((await createMockHost(`other-${Date.now()}@example.com`))._id);
const app = express();
app.use(express.json());
// The JWT middleware puts the signed-in host here; the routes rely on it.
app.use((req: any, _res, next) => {
  req.user = { hostId };
  next();
});
app.use("/guest", guestRoute);

const newGuest = async (name = "Alaa", host = hostId) =>
  String((await Guest.create({ name, phone: `408${Math.floor(Math.random() * 1e7)}`, host }))._id);
const set = (id: string, amount: number, note = "") => request(app).put("/guest/credit").send({ id, amount, note });

describe("a guest's credit", () => {
  beforeEach(async () => {
    hostId = String((await createMockHost(`credit-${Date.now()}@example.com`))._id);
  });

  it("is set on the guest, with its reason, and read back", async () => {
    const id = await newGuest();
    expect((await set(id, 25, "moved from King & Queen to Chill")).body).toEqual({
      credit: 25,
      note: "moved from King & Queen to Chill",
    });
    expect((await request(app).get(`/guest/credit/${id}`)).body).toEqual({
      credit: 25,
      note: "moved from King & Queen to Chill",
    });
  });

  it("is never written onto a stay", async () => {
    const id = await newGuest();
    await set(id, 25, "room move");
    expect(await Day.countDocuments({ "bookings.fees.label": "Credit" })).toBe(0);
  });

  it("is corrected by typing the right amount, not added to", async () => {
    const id = await newGuest();
    await set(id, 250, "room move"); // a typo
    expect((await set(id, 25, "room move")).body.credit).toBe(25);
  });

  it("is removed with 0, and its reason goes with it", async () => {
    const id = await newGuest();
    await set(id, 25, "room move");
    expect((await set(id, 0)).body).toEqual({ credit: 0, note: "" });
  });

  it("refuses a negative amount and the AirBnB placeholder", async () => {
    const id = await newGuest();
    expect((await set(id, -5)).status).toBe(400);
    const airbnb = await newGuest("AirBnB");
    expect((await set(airbnb, 25)).status).toBe(400);
  });

  it("is only the signed-in host's to read or change", async () => {
    const someoneElses = await newGuest("Alaa", await otherHost());
    expect((await set(someoneElses, 25)).status).toBe(404);
    expect((await request(app).get(`/guest/credit/${someoneElses}`)).status).toBe(404);
  });
});
