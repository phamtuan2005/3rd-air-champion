import express, { Request } from "express";
import PushSubscription from "../model/pushSubscriptionSchema";
import { requireManager } from "../middleware/requireManager";
import { PUSH_TOPICS, cleanTopics, pushConfigured, pushToHost, topicsOf, vapidPublicKey } from "../util/pushAlert";

// TiMag's "Phone alerts" switch (see util/pushAlert for how the alert is sent).
//
// Behind the JWT gate and requireManager: TiBook signs in too, and a guest who
// could subscribe here would be told about every other guest's request.

const router = express.Router();
router.use(requireManager as any);

const hostOf = (req: Request) => String((req as any).user.hostId);

// Express 4 does not catch a rejected async handler, and server.ts has no
// unhandledRejection hook, so one Mongo error here (mongod down, or two
// subscribes racing into a duplicate-key error) would take the whole backend
// down with it. Every handler goes through this, as every other route does
// its own try/catch.
const safe =
  (fn: (req: Request, res: any) => Promise<unknown>) =>
  async (req: Request, res: any) => {
    try {
      await fn(req, res);
    } catch (err: any) {
      console.error("push route:", err?.message ?? err);
      if (!res.headersSent) res.status(500).json({ error: "Could not change phone alerts. Try again." });
    }
  };

// What TiMag needs to subscribe. `on: false` when the server has no VAPID keys
// yet, so TiMag can say alerts are not set up instead of offering a button
// that cannot work.
router.get("/key", (_req: Request, res: any) => {
  res.status(200).json(pushConfigured() ? { on: true, publicKey: vapidPublicKey() } : { on: false });
});

const isPushEndpoint = (v: unknown): v is string => {
  if (typeof v !== "string" || v.length > 2000) return false;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
};

router.post("/subscribe", safe(async (req: Request, res: any) => {
  if (!pushConfigured()) return res.status(409).json({ error: "Phone alerts are not set up on the server yet." });
  const sub = req.body?.subscription;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (!isPushEndpoint(sub?.endpoint) || typeof p256dh !== "string" || typeof auth !== "string") {
    return res.status(400).json({ error: "subscription must have an https endpoint and its keys" });
  }
  const who = typeof req.body?.who === "string" ? req.body.who.slice(0, 80) : "";
  // Upsert on the endpoint: the same browser turning alerts on again, or a
  // phone that moved to the other login, takes over its one row. TiMag saves
  // the phone again on every visit without saying what it hears, so its
  // topics are kept unless sent; a brand-new phone starts hearing everything,
  // and untick what it does not want.
  const topics = cleanTopics(req.body?.topics);
  const row: any = await PushSubscription.findOneAndUpdate(
    { endpoint: sub.endpoint },
    {
      $set: { host: hostOf(req), keys: { p256dh, auth }, who, ...(topics ? { topics } : {}) },
      ...(topics ? {} : { $setOnInsert: { topics: [...PUSH_TOPICS] } }),
    },
    { upsert: true, new: true },
  ).lean();
  res.status(200).json({ on: true, topics: topicsOf(row) });
}));

// What this phone hears: the ticks under the switch. Only this account's own
// row, as with unsubscribe.
router.post("/topics", safe(async (req: Request, res: any) => {
  const endpoint = req.body?.endpoint;
  const topics = cleanTopics(req.body?.topics);
  if (typeof endpoint !== "string" || !topics) return res.status(400).json({ error: "endpoint and topics are required" });
  const row: any = await PushSubscription.findOneAndUpdate({ endpoint, host: hostOf(req) }, { $set: { topics } }, { new: true }).lean();
  if (!row) return res.status(400).json({ error: "This phone is not signed up for alerts." });
  res.status(200).json({ on: true, topics: topicsOf(row) });
}));

// Only this account's own row can be removed, so knowing an endpoint is not
// enough to switch off someone else's alerts.
router.post("/unsubscribe", safe(async (req: Request, res: any) => {
  const endpoint = req.body?.endpoint;
  if (typeof endpoint !== "string") return res.status(400).json({ error: "endpoint is required" });
  await PushSubscription.deleteOne({ endpoint, host: hostOf(req) });
  res.status(200).json({ on: false });
}));

// "Send a test" in TiMag, so the host knows it works before a guest needs it.
router.post("/test", safe(async (req: Request, res: any) => {
  if (!pushConfigured()) return res.status(409).json({ error: "Phone alerts are not set up on the server yet." });
  const result = await pushToHost(
    hostOf(req),
    {
      title: "TiMag alerts are on",
      body: "This is how a new alert will look.",
      tag: "timag-test",
      url: "/mag",
    },
    "any",
  );
  res.status(200).json(result);
}));

export default router;
