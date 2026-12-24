import express from "express";
import request from "supertest";
import { phoneRouter, hostRouter, resetPhoneMisses, setPhoneClock } from "../reminderPhoneRoute";
import pushRoute from "../pushRoute";
import Room from "../../model/roomSchema";
import PushSubscription from "../../model/pushSubscriptionSchema";
import { createMockHost } from "../../model/test/util/mockHost";
import { createBookingRequest } from "../../util/createBookingRequest";
import { bookingRequestAlert } from "../../util/bookingRequestAlert";
import { alertHoursReported, flushBookingRequestAlerts, setPushSender, PushTarget } from "../../util/pushAlert";

// The host being told a guest has sent a booking request, while TiMag is
// closed: a phone notification (web push) and a text from the host's own
// phone (the macro that already texts guests). Asked for on 2026-12-13
// because a request could sit unseen until the host happened to open TiMag.

let user: any = null;
const app = express();
app.use(express.json());
app.use("/reminder-phone", phoneRouter);
app.use((req: any, _res, next) => {
  if (user) req.user = user;
  next();
});
app.use("/reminder-phone-host", hostRouter);
app.use("/push", pushRoute);

let seq = 0;
const house = async () => {
  seq += 1;
  const host: any = await createMockHost(`request-alerts-${seq}-${Date.now()}@example.com`);
  const king: any = await new Room({ host: host._id, name: "King", price: 90, roomCode: "K1" }).save();
  const queen: any = await new Room({ host: host._id, name: "Queen", price: 80, roomCode: "Q1" }).save();
  user = { hostId: String(host._id), role: "host" };
  const key = (await request(app).post("/reminder-phone-host/key").send({ confirm: true })).body.key as string;
  user = null;
  return { host: String(host._id), key, king: String(king._id), queen: String(queen._id) };
};

const ask = (key: string) => request(app).post("/reminder-phone/request-alert").set("Authorization", `Bearer ${key}`);

const guestAsks = (host: string, room: string, date: string, over: Partial<{ guestName: string; guestPhone: string; duration: number }> = {}) =>
  createBookingRequest({
    host,
    guestName: over.guestName ?? "Mai Tran",
    guestPhone: over.guestPhone ?? "408-555-0101",
    date,
    room,
    duration: over.duration ?? 2,
    numberOfGuests: 1,
  });

// The phone asks a little later than the guest sent: past the few seconds the
// endpoint waits for the rest of a cart to land.
const later = (ms: number) => setPhoneClock(() => new Date(Date.now() + ms));

beforeEach(() => {
  resetPhoneMisses();
  setPhoneClock(() => new Date());
  user = null;
});

describe("what the host is told", () => {
  const rooms = new Map([["k", "King"], ["q", "Queen"]]);

  it("names the guest, room, first night and nights", () => {
    const a = bookingRequestAlert([{ guestName: "Mai Tran", date: "2026-12-20", duration: 3, numberOfGuests: 1, room: "k" }], rooms);
    expect(a.body).toBe("Mai Tran: King, Dec 20, 3 nights");
    expect(a.text).toBe("TiMag: new booking request from Mai Tran: King, Dec 20, 3 nights. Open TiMag to answer.");
  });

  it("says one night, and how many guests when more than one", () => {
    const a = bookingRequestAlert([{ guestName: "Eddie", date: "2026-12-31", duration: 1, numberOfGuests: 2, room: "q" }], rooms);
    expect(a.body).toBe("Eddie (2 guests): Queen, Dec 31, 1 night");
  });

  // TiBook writes one request per stay; five buzzes would read as five guests.
  it("lists a guest's several stays in one alert", () => {
    const a = bookingRequestAlert(
      [
        { guestName: "Mai", date: "2026-12-20", duration: 2, numberOfGuests: 1, room: "k" },
        { guestName: "Mai", date: "2027-01-03", duration: 1, numberOfGuests: 1, room: "q" },
      ],
      rooms,
    );
    expect(a.body).toBe("Mai, 2 stays: King, Dec 20, 2 nights; Queen, Jan 3, 1 night");
  });

  // Keyed by UTC day: a server west of UTC must not call Dec 20 the 19th.
  it("reads a stored date by its UTC day", () => {
    const a = bookingRequestAlert([{ guestName: "Mai", date: new Date("2026-12-20T00:00:00Z"), duration: 1, numberOfGuests: 1, room: "k" }], rooms);
    expect(a.body).toContain("Dec 20");
  });
});

describe("the phone texting the host about a new request", () => {
  it("hands out a new request once", async () => {
    const { host, key, king } = await house();
    await guestAsks(host, king, "2026-12-20");
    later(10_000);
    const first = await ask(key);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({
      due: true,
      message: "TiMag: new booking request from Mai Tran: King, Dec 20, 2 nights. Open TiMag to answer.",
      left: 0,
    });
    // Claimed as handed out: the next run of the macro does not text it again.
    expect((await ask(key)).body.due).toBe(false);
  });

  it("never gives the phone a number to text or the door code", async () => {
    const { host, key, king } = await house();
    await guestAsks(host, king, "2026-12-20");
    later(10_000);
    const body = (await ask(key)).body;
    expect(body.phone).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain("555");
  });

  it("texts a guest's whole cart as one message", async () => {
    const { host, key, king, queen } = await house();
    await Promise.all([guestAsks(host, king, "2026-12-20"), guestAsks(host, queen, "2027-01-03", { duration: 1 })]);
    later(10_000);
    const body = (await ask(key)).body;
    expect(body.message).toContain("2 stays");
    expect(body.left).toBe(0);
  });

  it("texts two guests separately, and says one is left", async () => {
    const { host, key, king, queen } = await house();
    await guestAsks(host, king, "2026-12-20");
    await guestAsks(host, queen, "2026-12-21", { guestName: "Eddie Lo", guestPhone: "408-555-0202" });
    later(10_000);
    const first = (await ask(key)).body;
    expect(first.left).toBe(1);
    const second = (await ask(key)).body;
    expect(second.message).toContain("Eddie Lo");
    expect((await ask(key)).body.due).toBe(false);
  });

  // The rest of the cart may still be landing.
  it("waits a few seconds after the guest presses Send", async () => {
    const { host, key, king } = await house();
    await guestAsks(host, king, "2026-12-20");
    expect((await ask(key)).body.due).toBe(false);
    later(10_000);
    expect((await ask(key)).body.due).toBe(true);
  });

  // A macro switched on after a week off must not text the whole backlog.
  it("does not text requests hours old", async () => {
    const { host, key, king } = await house();
    await guestAsks(host, king, "2026-12-20");
    later(3 * 60 * 60 * 1000);
    expect((await ask(key)).body.due).toBe(false);
  });

  it("does not text a request the host already answered", async () => {
    const { host, key, king } = await house();
    const r: any = await guestAsks(host, king, "2026-12-20");
    r.status = "confirmed";
    await r.save();
    later(10_000);
    expect((await ask(key)).body.due).toBe(false);
  });

  it("turns away a wrong key, and a key after the phone is turned off", async () => {
    const { host, key } = await house();
    expect((await ask(`ttr_${"x".repeat(43)}`)).status).toBe(401);
    user = { hostId: host, role: "host" };
    await request(app).post("/reminder-phone-host/off");
    user = null;
    expect((await ask(key)).status).toBe(401);
  });
});

describe("phone notifications", () => {
  const sent: { target: PushTarget; payload: any }[] = [];
  let refuse: number | null = null;
  const env = { ...process.env };

  beforeEach(() => {
    sent.length = 0;
    refuse = null;
    process.env.VAPID_PUBLIC_KEY = "BPublicKeyForTests";
    process.env.VAPID_PRIVATE_KEY = "private";
    process.env.VAPID_SUBJECT = "mailto:test@example.com";
    setPushSender(async (target, payload) => {
      if (refuse) throw Object.assign(new Error("refused"), { statusCode: refuse });
      sent.push({ target, payload: JSON.parse(payload) });
    });
  });
  afterEach(async () => {
    await flushBookingRequestAlerts();
    setPushSender(null);
    process.env = { ...env };
  });

  const subscribe = (host: string, endpoint = "https://fcm.googleapis.com/fcm/send/abc") => {
    user = { hostId: host, role: "host" };
    return request(app)
      .post("/push/subscribe")
      .send({ subscription: { endpoint, keys: { p256dh: "p", auth: "a" } }, who: "Android phone" });
  };

  it("buzzes the host's phone once for a guest's whole cart", async () => {
    const { host, king, queen } = await house();
    expect((await subscribe(host)).status).toBe(200);
    await Promise.all([guestAsks(host, king, "2026-12-20"), guestAsks(host, queen, "2027-01-03", { duration: 1 })]);
    await flushBookingRequestAlerts();
    expect(sent).toHaveLength(1);
    expect(sent[0].payload).toMatchObject({
      title: "New booking request",
      tag: expect.stringMatching(/^booking-request-/),
      url: "/mag?open=requests",
    });
    expect(sent[0].payload.body).toContain("2 stays");
  });

  it("does not buzz again when the same stay is asked for twice", async () => {
    const { host, king } = await house();
    await subscribe(host);
    await guestAsks(host, king, "2026-12-20");
    await flushBookingRequestAlerts();
    await guestAsks(host, king, "2026-12-20");
    await flushBookingRequestAlerts();
    expect(sent).toHaveLength(1);
  });

  it("only buzzes this house's phones", async () => {
    const a = await house();
    const b = await house();
    await subscribe(a.host, "https://fcm.googleapis.com/fcm/send/a");
    await subscribe(b.host, "https://fcm.googleapis.com/fcm/send/b");
    await guestAsks(a.host, a.king, "2026-12-20");
    await flushBookingRequestAlerts();
    expect(sent.map((s) => s.target.endpoint)).toEqual(["https://fcm.googleapis.com/fcm/send/a"]);
  });

  // An uninstalled TiMag answers 410 forever; it is dropped, not retried.
  it("forgets a phone whose subscription is gone", async () => {
    const { host, king } = await house();
    await subscribe(host);
    refuse = 410;
    await guestAsks(host, king, "2026-12-20");
    await flushBookingRequestAlerts();
    expect(await PushSubscription.countDocuments({ host })).toBe(0);
  });

  // 403 = subscribed under an old VAPID key; it will never get through again.
  it("forgets a phone subscribed under a key the server no longer has", async () => {
    const { host, king } = await house();
    await subscribe(host);
    refuse = 403;
    await guestAsks(host, king, "2026-12-20");
    await flushBookingRequestAlerts();
    expect(await PushSubscription.countDocuments({ host })).toBe(0);
  });

  it("keeps a phone when the push service is only having a bad moment", async () => {
    const { host, king } = await house();
    await subscribe(host);
    refuse = 503;
    await guestAsks(host, king, "2026-12-20");
    await flushBookingRequestAlerts();
    expect(await PushSubscription.countDocuments({ host })).toBe(1);
  });

  // The guest's request is what matters; an alert failing must never lose it.
  it("saves the request even when every alert fails", async () => {
    const { host, king } = await house();
    await subscribe(host);
    setPushSender(async () => { throw new Error("network down"); });
    const r: any = await guestAsks(host, king, "2026-12-20");
    await flushBookingRequestAlerts();
    expect(r._id).toBeDefined();
  });

  it("is for the host and cohosts only", async () => {
    const { host } = await house();
    user = { hostId: host, role: "TiBook" };
    expect((await request(app).post("/push/subscribe").send({})).status).toBe(403);
    user = null;
    expect((await request(app).get("/push/key")).status).toBe(401);
  });

  it("takes only an https push address", async () => {
    const { host } = await house();
    user = { hostId: host, role: "host" };
    const res = await request(app)
      .post("/push/subscribe")
      .send({ subscription: { endpoint: "http://example.com/x", keys: { p256dh: "p", auth: "a" } } });
    expect(res.status).toBe(400);
  });

  it("one browser turning alerts on twice is still one alert", async () => {
    const { host } = await house();
    await subscribe(host);
    await subscribe(host);
    expect(await PushSubscription.countDocuments({ host })).toBe(1);
  });

  it("cannot switch off another house's phone", async () => {
    const a = await house();
    const b = await house();
    await subscribe(a.host, "https://fcm.googleapis.com/fcm/send/a");
    user = { hostId: b.host, role: "host" };
    await request(app).post("/push/unsubscribe").send({ endpoint: "https://fcm.googleapis.com/fcm/send/a" });
    expect(await PushSubscription.countDocuments({ host: a.host })).toBe(1);
  });

  it("tells TiMag when the server has no keys yet, so it hides the button", async () => {
    const { host } = await house();
    delete process.env.VAPID_PUBLIC_KEY;
    user = { hostId: host, role: "host" };
    expect((await request(app).get("/push/key")).body).toEqual({ on: false });
  });

  // Each phone picks what it hears (host, 2026-12-14): Cindy watches the
  // cleaners' hours, Anh-Tuan the booking requests.
  describe("what each phone hears", () => {
    const hoursFrom = (host: string) =>
      alertHoursReported({ host, entryId: "e1", name: "Linh", hours: 2.5, date: "2026-12-14" });
    const setTopics = (host: string, endpoint: string, topics: string[]) => {
      user = { hostId: host, role: "host" };
      return request(app).post("/push/topics").send({ endpoint, topics });
    };

    it("a new phone hears both, and a cleaner's hours open Staffing", async () => {
      const { host } = await house();
      expect((await subscribe(host)).body).toEqual({ on: true, topics: ["requests", "hours", "payments", "airbnb"] });
      await hoursFrom(host);
      expect(sent).toHaveLength(1);
      expect(sent[0].payload).toMatchObject({
        title: "Linh reported 2.5 hours",
        body: "For 2026-12-14. Open Staffing to approve it.",
        url: "/mag?open=hours",
      });
    });

    it("a phone that unticks hours still gets requests, and the other way round", async () => {
      const { host, king } = await house();
      const cindy = "https://fcm.googleapis.com/fcm/send/cindy";
      const anh = "https://fcm.googleapis.com/fcm/send/anh";
      await subscribe(host, cindy);
      await subscribe(host, anh);
      expect((await setTopics(host, cindy, ["hours"])).body).toEqual({ on: true, topics: ["hours"] });
      await setTopics(host, anh, ["requests"]);
      await hoursFrom(host);
      expect(sent.map((x) => x.target.endpoint)).toEqual([cindy]);
      sent.length = 0;
      await guestAsks(host, king, "2026-12-20");
      await flushBookingRequestAlerts();
      expect(sent.map((x) => x.target.endpoint)).toEqual([anh]);
    });

    // The host's phone signed up before there were topics, and TiMag saves it
    // again on every visit without saying what it hears.
    it("a phone from before topics keeps hearing requests only, visit after visit", async () => {
      const { host } = await house();
      const endpoint = "https://fcm.googleapis.com/fcm/send/old";
      await PushSubscription.collection.insertOne({ host: new (require("mongoose").Types.ObjectId)(host), endpoint, keys: { p256dh: "p", auth: "a" }, who: "" });
      expect((await subscribe(host, endpoint)).body).toEqual({ on: true, topics: ["requests"] });
      await hoursFrom(host);
      expect(sent).toHaveLength(0);
    });

    it("the test alert reaches a phone whatever it hears", async () => {
      const { host } = await house();
      const endpoint = "https://fcm.googleapis.com/fcm/send/none";
      await subscribe(host, endpoint);
      await setTopics(host, endpoint, []);
      user = { hostId: host, role: "host" };
      expect((await request(app).post("/push/test")).body).toMatchObject({ sent: 1 });
    });

    it("cannot change what another house's phone hears", async () => {
      const a = await house();
      const b = await house();
      const endpoint = "https://fcm.googleapis.com/fcm/send/a2";
      await subscribe(a.host, endpoint);
      expect((await setTopics(b.host, endpoint, [])).status).toBe(400);
      expect((await PushSubscription.findOne({ endpoint }).lean() as any).topics).toEqual(["requests", "hours", "payments", "airbnb"]);
    });
  });
});
