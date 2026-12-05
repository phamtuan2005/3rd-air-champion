import express from "express";
import request from "supertest";
import guestRoute from "../guestRoute";
import Guest from "../../model/guestSchema";
import Day from "../../model/daySchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { unusedCredit } from "../../util/guestCredit";

// A guest's credits (host, 2026-12-05): Alaa was owed $25 for being moved from
// King and Queen to Chill. Credit is the GUEST's — the first version wrote it
// onto his next stay, one he had already settled. Every credit is kept as its
// own entry, and the host edits it, marks it used or not, and removes it when
// it was a mistake. TiBook shows the guest only what is not yet used.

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
  String((await Guest.create({ name, phone: `408${Math.floor(1e6 + Math.random() * 9e6)}`, host }))._id);
const give = (id: string, amount: number, note = "") => request(app).post("/guest/credit").send({ id, amount, note });
const change = (id: string, creditId: string, body: object) =>
  request(app).patch("/guest/credit").send({ id, creditId, ...body });

describe("a guest's credits", () => {
  beforeEach(async () => {
    hostId = String((await createMockHost(`credit-${Date.now()}@example.com`))._id);
  });

  it("keeps each credit given as its own entry, not yet used", async () => {
    const id = await newGuest();
    await give(id, 25, "Relocation credit");
    const res = await give(id, 10, "Late cleaning");
    expect(res.body.unused).toBe(35);
    expect(res.body.credits).toHaveLength(2);
    expect(res.body.credits[0]).toMatchObject({ used: false, usedOn: "" });
  });

  it("is never written onto a stay", async () => {
    const id = await newGuest();
    await give(id, 25, "room move");
    expect(await Day.countDocuments({ "bookings.fees.label": "Credit" })).toBe(0);
  });

  it("fixes one credit's amount or reason without touching the others", async () => {
    const id = await newGuest();
    await give(id, 250, "room move"); // a typo
    const { credits } = (await give(id, 10, "other")).body;
    const typo = credits.find((c: any) => c.amount === 250);
    const res = await change(id, typo.id, { amount: 25, note: "Relocation credit" });
    expect(res.body.unused).toBe(35);
    expect(res.body.credits.map((c: any) => c.amount).sort()).toEqual([10, 25]);
  });

  it("marks a credit used, keeps it on record, and can undo that", async () => {
    const id = await newGuest();
    const { credits } = (await give(id, 25, "room move")).body;
    const used = await change(id, credits[0].id, { used: true });
    expect(used.body.unused).toBe(0);
    expect(used.body.credits).toHaveLength(1);
    expect(used.body.credits[0].used).toBe(true);
    expect(used.body.credits[0].usedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const back = await change(id, credits[0].id, { used: false });
    expect(back.body.unused).toBe(25);
    expect(back.body.credits[0].usedOn).toBe("");
  });

  it("removes a credit entered by mistake", async () => {
    const id = await newGuest();
    const { credits } = (await give(id, 25, "oops")).body;
    const res = await request(app).delete(`/guest/credit/${id}/${credits[0].id}`);
    expect(res.body).toEqual({ credits: [], unused: 0 });
  });

  it("tells TiBook only what is not yet used", () => {
    // What guest-by-phone hands TiBook as creditLeft / creditNote.
    const entry = (amount: number, note: string, used: boolean) =>
      ({ id: "x", amount, note, givenOn: "2026-12-05", used, usedOn: used ? "2026-12-06" : "" });
    expect(unusedCredit([entry(25, "Relocation credit", false), entry(10, "Old one", true)])).toEqual({
      total: 25,
      note: "Relocation credit",
    });
  });

  it("refuses a zero or negative amount and the AirBnB placeholder", async () => {
    const id = await newGuest();
    expect((await give(id, 0)).status).toBe(400);
    expect((await give(id, -5)).status).toBe(400);
    expect((await give(await newGuest("AirBnB"), 25)).status).toBe(400);
  });

  it("is only the signed-in host's to read or change", async () => {
    const someoneElses = await newGuest("Alaa", await otherHost());
    expect((await give(someoneElses, 25)).status).toBe(404);
    expect((await request(app).get(`/guest/credit/${someoneElses}`)).status).toBe(404);
  });
});
