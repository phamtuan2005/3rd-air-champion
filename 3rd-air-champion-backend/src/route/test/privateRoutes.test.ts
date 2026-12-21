import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import bookingRequestRoute from "../bookingRequestRoute";
import wishListRoute from "../wishListRoute";
import hostRoute from "../hostRoute";
import authenticationRoute from "../authenticationRoute";
import { authenticateToken, SECRET_TOKEN } from "../../middleware/authenticateJWT";
import { tibookScope } from "../../middleware/tibookScope";
import { INTERNAL_GRAPHQL_HEADER, internalGraphQLKey, requireInternalGraphQL } from "../../util/internalGraphQL";
import { withStayCodes } from "../../util/stayCodes";
import Calendar from "../../model/calendarSchema";
import Guest from "../../model/guestSchema";
import Room from "../../model/roomSchema";
import Host from "../../model/hostSchema";
import BookingRequest from "../../model/bookingRequestSchema";
import { createMockHost } from "../../model/test/util/mockHost";

// 2026-12-20: the door code was readable without signing in, by several roads
// at once — /graphql with no login, the host's routes in front of the JWT gate,
// TiBook's public login reaching every route behind it, and a sign-up that
// made anyone a cohost. Each test here is one of those roads, closed.

// The same order as server.ts.
const app = () => {
  const a = express();
  a.use(express.json());
  a.use("/graphql", requireInternalGraphQL, (_req, res) => {
    res.status(200).json({ data: { ok: true } });
  });
  const api = express.Router();
  api.use("/auth", authenticationRoute);
  api.use("/booking-request", bookingRequestRoute);
  api.use("/wish-list", wishListRoute);
  api.use(authenticateToken as any);
  api.use(tibookScope as any);
  api.use("/host", hostRoute);
  api.use("/room", (_req, res) => {
    res.status(200).json({ reached: true });
  });
  a.use("/api", api);
  return a;
};

const token = (hostId: string, role: string) => `Bearer ${jwt.sign({ hostId, role }, SECRET_TOKEN)}`;
const HOUSE = "64b000000000000000000001";
const OTHER = "64b000000000000000000002";

describe("/graphql", () => {
  // As on the server, where the .env sets SECRET_TOKEN.
  const OLD = process.env.SECRET_TOKEN;
  beforeEach(() => {
    process.env.SECRET_TOKEN = OLD || "set-for-this-test";
  });
  afterEach(() => {
    if (OLD === undefined) delete process.env.SECRET_TOKEN;
    else process.env.SECRET_TOKEN = OLD;
  });

  it("turns away a query with no key", async () => {
    const res = await request(app()).post("/graphql").send({ query: "{ hosts { doorCode } }" });
    expect(res.status).toBe(401);
    expect(res.body.data).toBeUndefined();
  });

  it("turns away a host's own token: only this server queries it", async () => {
    const res = await request(app()).post("/graphql").set("Authorization", token(HOUSE, "Host")).send({});
    expect(res.status).toBe(401);
  });

  it("turns away a wrong key", async () => {
    const res = await request(app()).post("/graphql").set(INTERNAL_GRAPHQL_HEADER, "guess").send({});
    expect(res.status).toBe(401);
  });

  it("answers this server's own key", async () => {
    const res = await request(app()).post("/graphql").set(INTERNAL_GRAPHQL_HEADER, internalGraphQLKey()).send({});
    expect(res.status).toBe(200);
  });

  // With no SECRET_TOKEN the key cannot come from the secret, which is written
  // in the repository; this machine's own queries still get through.
  it("with no secret set, answers this machine and not a forwarded request", async () => {
    delete process.env.SECRET_TOKEN;
    expect((await request(app()).post("/graphql").send({})).status).toBe(200);
    expect((await request(app()).post("/graphql").set("X-Forwarded-For", "203.0.113.9").send({})).status).toBe(401);
  });
});

describe("the host's booking requests and wish lists", () => {
  it("sign in now", async () => {
    const a = app();
    expect((await request(a).post("/api/booking-request/get/host").send({ hostId: HOUSE })).status).toBe(401);
    expect((await request(a).put("/api/booking-request/update/status").send({ id: OTHER, status: "confirmed" })).status).toBe(401);
    expect((await request(a).post("/api/booking-request/delete").send({ id: OTHER })).status).toBe(401);
    expect((await request(a).get("/api/wish-list/get/host").query({ hostId: HOUSE })).status).toBe(401);
    expect((await request(a).patch("/api/wish-list/status").send({ id: OTHER, status: "booked" })).status).toBe(401);
    expect((await request(a).delete(`/api/wish-list/${OTHER}`)).status).toBe(401);
  });

  it("are not another house's to read", async () => {
    const a = app();
    const asOther = token(OTHER, "Host");
    expect((await request(a).post("/api/booking-request/get/host").set("Authorization", asOther).send({ hostId: HOUSE })).status).toBe(401);
    expect((await request(a).get("/api/wish-list/get/host").set("Authorization", asOther).query({ hostId: HOUSE })).status).toBe(401);
  });

  it("are not TiBook's to change", async () => {
    const res = await request(app())
      .post("/api/booking-request/delete")
      .set("Authorization", token(OTHER, "TiBook"))
      .send({ id: OTHER });
    expect(res.status).toBe(403);
  });

  it("change only the host's own request", async () => {
    const host = await createMockHost("own-requests@example.com");
    const other = await createMockHost("other-requests@example.com");
    const theirs = await BookingRequest.create({
      host: other._id, guestName: "Susan", guestPhone: "4085550199", date: new Date("2026-12-24"),
      room: OTHER, duration: 1, numberOfGuests: 1, status: "pending",
    });
    const res = await request(app())
      .post("/api/booking-request/delete")
      .set("Authorization", token(String(host._id), "Host"))
      .send({ id: String(theirs._id) });
    expect(res.status).toBe(404);
    expect(await BookingRequest.findById(theirs._id)).not.toBeNull();
  });
});

describe("TiBook's login, which every visitor's browser holds", () => {
  it("cannot change the door code, or reach any route TiBook does not read", async () => {
    const a = app();
    const asTiBook = token(OTHER, "TiBook");
    expect((await request(a).put("/api/host/update/doorcode").set("Authorization", asTiBook).send({ id: HOUSE, doorCode: "0000" })).status).toBe(401);
    expect((await request(a).post("/api/room/delete").set("Authorization", asTiBook).send({ id: HOUSE })).status).toBe(401);
    expect((await request(a).post("/api/host/get").set("Authorization", asTiBook).send({})).status).toBe(401);
  });

  it("still reaches the reads TiBook makes", async () => {
    const res = await request(app()).post("/api/room/get/host").set("Authorization", token(OTHER, "TiBook")).send({ host: HOUSE });
    expect(res.status).toBe(200);
  });

  it("and an unknown role reaches nothing", async () => {
    const res = await request(app()).post("/api/room/get/host").set("Authorization", token(HOUSE, "Guest")).send({ host: HOUSE });
    expect(res.status).toBe(401);
  });
});

describe("a host's own record", () => {
  it("is not another house's token's to read or change", async () => {
    const a = app();
    const asOther = token(OTHER, "Host");
    expect((await request(a).post("/api/host/get/one").set("Authorization", asOther).send({ id: HOUSE })).status).toBe(401);
    expect((await request(a).put("/api/host/update/doorcode").set("Authorization", asOther).send({ id: HOUSE, doorCode: "0000" })).status).toBe(401);
  });
});

// The live page signed in with the host's own email and password, so "TiBook"
// was a Host to the server and every test above passed while it read everything.
describe("the token TiBook is given", () => {
  const ask = (a: any, body: any) => request(a).post("/api/auth/tibook").send(body);

  it("needs no password, and is TiBook's and never the host's", async () => {
    const res = await ask(app(), { host: HOUSE, role: "Host", cohostId: OTHER });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(["token"]);
    expect(jwt.verify(res.body.token, SECRET_TOKEN)).toMatchObject({ hostId: HOUSE, role: "TiBook" });
    expect((jwt.verify(res.body.token, SECRET_TOKEN) as any).cohostId).toBeUndefined();
  });

  it("reads what TiBook reads and cannot touch the house", async () => {
    const a = app();
    const auth = `Bearer ${(await ask(a, { host: HOUSE })).body.token}`;
    expect((await request(a).post("/api/room/get/host").set("Authorization", auth).send({ host: HOUSE })).status).toBe(200);
    expect((await request(a).put("/api/host/update/doorcode").set("Authorization", auth).send({ id: HOUSE, doorCode: "0000" })).status).toBe(401);
    expect((await request(a).post("/api/booking-request/delete").set("Authorization", auth).send({ id: OTHER })).status).not.toBe(200);
    expect((await request(a).get("/api/wish-list/get/host").query({ hostId: HOUSE }).set("Authorization", auth)).status).not.toBe(200);
  });

  it("asks which house", async () => {
    expect((await ask(app(), {})).status).toBe(400);
    expect((await ask(app(), { host: { $ne: null } })).status).toBe(400);
  });
});

describe("signing up", () => {
  const OLD = process.env.ALLOW_HOST_SIGNUP;
  afterEach(() => {
    if (OLD === undefined) delete process.env.ALLOW_HOST_SIGNUP;
    else process.env.ALLOW_HOST_SIGNUP = OLD;
  });

  it("does not make a stranger a cohost of the house", async () => {
    const res = await request(app())
      .post("/api/auth/register")
      .send({ host: HOUSE, email: "stranger@example.com", password: "x", name: "Stranger" });
    expect(res.status).toBe(400);
    expect(res.body.token).toBeUndefined();
  });

  it("does not let a cohost or TiBook add a cohost either", async () => {
    for (const role of ["Cohost", "TiBook"]) {
      const res = await request(app())
        .post("/api/auth/register")
        .set("Authorization", token(HOUSE, role))
        .send({ host: HOUSE, email: `by-${role}@example.com`, password: "x", name: "Someone" });
      expect(res.status).toBe(400);
    }
  });

  it("does not open a new host account unless the server allows it", async () => {
    delete process.env.ALLOW_HOST_SIGNUP;
    const res = await request(app()).post("/api/auth/register").send({ email: "new@example.com", password: "x", name: "New" });
    expect(res.status).toBe(400);
    expect(await Host.findOne({ email: "new@example.com" })).toBeNull();
  });
});

describe("a guest's codes, with their own stay", () => {
  const setUp = async () => {
    const host: any = await createMockHost("codes@example.com");
    await Host.updateOne({ _id: host._id }, { doorCode: "1234#", airbnbAddress: "1 Main St" });
    const cal = await Calendar.create({ host: host._id });
    const room = await Room.create({ host: host._id, name: "King", price: 80, roomCode: "1224#", checkInInstructions: "Door {{doorCode}}" });
    await Guest.create({ host: host._id, name: "Susan", phone: "(408) 555-0199" });
    const stay = (date: string) => ({ date: `${date}T00:00:00.000Z`, room: String(room._id), duration: 2 });
    return { cal: String(cal._id), stay };
  };

  it("gives the codes near the date, and the address before then", async () => {
    const { cal, stay } = await setUp();
    const [near, far] = await withStayCodes(cal, "408-555-0199", [stay("2026-12-22"), stay("2027-01-20")], "2026-12-20");
    expect(near).toMatchObject({ address: "1 Main St", doorCode: "1234#", roomCode: "1224#", checkInInstructions: "Door {{doorCode}}" });
    expect(far).toMatchObject({ address: "1 Main St" });
    expect(far).not.toHaveProperty("doorCode");
    expect(far).not.toHaveProperty("roomCode");
  });

  it("gives nothing for a stay that is over", async () => {
    const { cal, stay } = await setUp();
    const [past] = await withStayCodes(cal, "4085550199", [stay("2026-12-01")], "2026-12-20");
    expect(past).not.toHaveProperty("address");
    expect(past).not.toHaveProperty("doorCode");
  });

  // The guest lookup is unanchored, so part of a number finds somebody.
  it("gives nothing to a number that is only part of the guest's", async () => {
    const { cal, stay } = await setUp();
    const [s] = await withStayCodes(cal, "085550199", [stay("2026-12-22")], "2026-12-20");
    expect(s).not.toHaveProperty("doorCode");
    expect(s).not.toHaveProperty("address");
  });
});
