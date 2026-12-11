import express, { Request } from "express";
import Host from "../model/hostSchema";
import SentReminder from "../model/sentReminderSchema";
import { requireManager } from "../middleware/requireManager";
import {
  PHONE_SENDER,
  dueReminders,
  hashPhoneKey,
  houseClock,
  isSendingHour,
  loadReminderNights,
  looksLikePhoneKey,
  newPhoneKey,
  reminderMessage,
  textablePhone,
} from "../util/reminderPhone";

// The host's Android phone texting tomorrow's guests their reminder by itself
// (see util/reminderPhone for what is due, when, and in whose words).
//
// Two routers:
//
//  phone — PUBLIC, outside the JWT gate, because an automation app on the
//    phone has no TiMag login. The key IS the proof, checked on every request,
//    as TiWork's access code is. It hands out guests' phone numbers and the
//    door code, so: only its hash is stored; it is shown once when made; a new
//    one replaces the old; turning it off ends it at once; wrong keys are
//    slowed by IP. One reminder per answer, so a key that leaks is noticed on
//    the To Do (ticked "Sent by Phone") long before it is emptied.
//
//  host — behind the JWT gate and requireManager: the host turns the phone on
//    and off from TiMag, and TiMag saves the template here when it is edited.

// ── phone ───────────────────────────────────────────────────────────────────

export const phoneRouter = express.Router();

const WINDOW_MS = 15 * 60 * 1000;
const MAX_MISSES = 10;
const misses = new Map<string, { count: number; since: number }>();
export const resetPhoneMisses = () => misses.clear(); // for tests

const tooManyMisses = (ip: string) => {
  const m = misses.get(ip);
  if (!m) return false;
  if (Date.now() - m.since > WINDOW_MS) {
    misses.delete(ip);
    return false;
  }
  return m.count >= MAX_MISSES;
};
const recordMiss = (ip: string) => {
  const m = misses.get(ip);
  if (!m || Date.now() - m.since > WINDOW_MS) misses.set(ip, { count: 1, since: Date.now() });
  else m.count += 1;
};

const bearer = (req: Request) => {
  const h = String(req.headers.authorization ?? "");
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
};

// Tests pin the clock; the phone never can.
let clockNow: () => Date = () => new Date();
export const setPhoneClock = (fn: () => Date) => {
  clockNow = fn;
};

// The next reminder to text, claimed in the same step.
//
// Claiming as it is handed out (the box ticks "Sent by Phone" now, not after
// the phone reports back) is deliberate. An automation app cannot tell
// whether a text went through anyway, so a separate "sent" call would tick
// the box just as blindly — and if that call failed, the next ask would hand
// out the same reminder and the guest would get it twice. A guest getting a
// door code twice is worse than the rare text lost in the air, which the host
// sees on the To Do and can send again by hand.
//
// POST, because it changes something. 401 rather than 403 for a wrong key:
// CloudFront turns a 403 into index.html with a 200 (see authenticateJWT), and
// an automation app would read that page as a reminder.
//
// Always 200 with `due` otherwise, so the phone's loop is one test: send while
// `due` is true.
phoneRouter.post("/next", async (req: Request, res: any) => {
  const ip = req.ip ?? "";
  if (tooManyMisses(ip)) return res.status(429).json({ error: "Too many wrong keys. Try again later." });
  const key = bearer(req);
  if (!looksLikePhoneKey(key)) {
    recordMiss(ip);
    return res.status(401).json({ error: "Wrong key" });
  }
  try {
    const host: any = await Host.findOne({ reminderPhoneKeyHash: hashPhoneKey(key) })
      .select("_id calendar doorCode airbnbName airbnbAddress houseRules reminderTemplate reminderTemplateKnowsRules")
      .lean();
    if (!host) {
      recordMiss(ip);
      return res.status(401).json({ error: "Wrong key" });
    }

    const clock = houseClock(clockNow());
    if (!isSendingHour(clock.hour)) {
      return res.status(200).json({ due: false, reason: "Not sending hours at the house (7 AM to 9 PM)." });
    }

    const monthMap = await loadReminderNights(host.calendar, clock.tomorrow);
    const sent = await SentReminder.find({ host: host._id }).select("taskId").lean();
    const due = dueReminders(monthMap, clock.tomorrow, new Set(sent.map((s: any) => s.taskId)));

    // Claim one. The unique index on (host, taskId) settles two phones asking
    // at once: the loser moves on to the next reminder instead of sending a
    // second copy of this one.
    for (const r of due) {
      try {
        await SentReminder.create({ host: host._id, taskId: r.id, sentBy: PHONE_SENDER });
      } catch (error: any) {
        if (error?.code === 11000) continue;
        throw error;
      }
      return res.status(200).json({
        due: true,
        phone: textablePhone(r.booking.guest.phone),
        message: reminderMessage(host, r.booking, monthMap, clock.tomorrow),
        left: due.length - 1 - due.indexOf(r),
      });
    }
    return res.status(200).json({ due: false, reason: "Nothing to send." });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// ── host ────────────────────────────────────────────────────────────────────

export const hostRouter = express.Router();
hostRouter.use(requireManager as any);

hostRouter.get("/status", async (req: Request, res: any) => {
  const host: any = await Host.findById((req as any).user.hostId)
    .select("reminderPhoneKeyHash reminderPhoneKeyCreatedAt")
    .lean();
  if (!host) return res.status(404).json({ error: "Host not found" });
  res.status(200).json({ on: !!host.reminderPhoneKeyHash, since: host.reminderPhoneKeyCreatedAt ?? null });
});

// A new key, shown this once. Any earlier key stops working at the same moment.
// TiMag asks first and says so; the server refuses a request that did not.
// The template comes along, so the phone starts with the host's own wording
// rather than the default.
hostRouter.post("/key", async (req: Request, res: any) => {
  if (req.body?.confirm !== true) return res.status(400).json({ error: "confirm is required" });
  const key = newPhoneKey();
  const set: Record<string, any> = { reminderPhoneKeyHash: hashPhoneKey(key), reminderPhoneKeyCreatedAt: new Date() };
  if (typeof req.body?.template === "string") {
    set.reminderTemplate = req.body.template;
    set.reminderTemplateKnowsRules = !!req.body.knowsRules;
  }
  await Host.updateOne({ _id: (req as any).user.hostId }, { $set: set });
  res.status(200).json({ key });
});

hostRouter.post("/off", async (req: Request, res: any) => {
  await Host.updateOne({ _id: (req as any).user.hostId }, { $set: { reminderPhoneKeyHash: "" } });
  res.status(200).json({ on: false });
});

// Saved whenever the template is saved in TiMag, so the phone's text follows.
hostRouter.put("/template", async (req: Request, res: any) => {
  const { template, knowsRules } = req.body ?? {};
  if (typeof template !== "string" || template.length > 5000) {
    return res.status(400).json({ error: "template must be text of at most 5000 characters" });
  }
  await Host.updateOne(
    { _id: (req as any).user.hostId },
    { $set: { reminderTemplate: template, reminderTemplateKnowsRules: !!knowsRules } },
  );
  res.status(200).json({ saved: true });
});
