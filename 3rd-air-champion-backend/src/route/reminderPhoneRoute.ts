import { nextGuestText } from "../util/autoBookTexts";
import express, { Request } from "express";
import Host from "../model/hostSchema";
import { isAirbnbText, isSignInCode, syncSoon } from "../util/airbnbTextSync";
import { readAirbnbAlert } from "../util/airbnbAlertText";
import { saveAlert } from "../util/airbnbAlerts";
import SentReminder from "../model/sentReminderSchema";
import BookingRequest from "../model/bookingRequestSchema";
import Room from "../model/roomSchema";
import { bookingRequestAlert } from "../util/bookingRequestAlert";
import { requireManager } from "../middleware/requireManager";
import { readPhoneMessage } from "../util/paymentText";
import { confirmPayment, depositAlert, loadAsked, loadHandMarked, loadHeldGuests, loadPayers, nextPaidText, paymentAlert, recordPayment, withAsked } from "../util/payments";
import { anotherAskedTheSame, confirmsItself, markedFor, readPayment, requestConfirmsItself, suggestFor } from "../util/paymentMatch";
import { pushToHost } from "../util/pushAlert";
import { nextOutgoingText } from "../util/openRequests";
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
      .select(
        "_id name calendar doorCode airbnbName airbnbAddress houseRules reminderTemplate reminderTemplateKnowsRules cancellationFullRefundDays cancellationHalfRefundDays",
      )
      .lean();
    if (!host) {
      recordMiss(ip);
      return res.status(401).json({ error: "Wrong key" });
    }

    // First, a guest the server has just booked (util/autoBookTexts): their
    // welcome and booking confirmation, at any hour, before any reminder. The
    // same answer shape, so the macro that sends reminders sends these too.
    const owed = await nextGuestText(host, clockNow());
    if (owed) return res.status(200).json({ due: true, ...owed });

    // Then a guest whose payment the host has just confirmed. After the above,
    // so nobody hears "payment received" before their booking confirmation.
    const paid = await nextPaidText(host._id, clockNow());
    if (paid) return res.status(200).json({ due: true, ...paid });
    // Then a text the host asked for by hand, such as a payment reminder.
    const asked = await nextOutgoingText(host._id, clockNow());
    if (asked) return res.status(200).json({ due: true, ...asked });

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

// The guest's confirmation, seconds after the host's tap (host, 2026-12-24:
// "text message send right the way to the guest", and of a half-hour wait, "no
// business can accept"). /next hands out the same texts, but its macro also
// does the reminders and comes round slowly; this one only ever has a
// confirmation. Both claim a text as they hand it out, so having the two
// macros on never sends one twice.
//
// ?wait=20 keeps the request open until there is a text to send, so the phone
// has it a second after the tap instead of at its next round. Under 30 s: the
// macro asks every 30, and CloudFront gives up on an answer after 30.
export const MAX_WAIT_S = 20;
phoneRouter.post("/confirmation", async (req: Request, res: any) => {
  const ip = req.ip ?? "";
  if (tooManyMisses(ip)) return res.status(429).json({ error: "Too many wrong keys. Try again later." });
  const key = bearer(req);
  if (!looksLikePhoneKey(key)) {
    recordMiss(ip);
    return res.status(401).json({ error: "Wrong key" });
  }
  // The phone hung up: hand out nothing more, or the text would be claimed
  // with nobody there to send it.
  let gone = false;
  res.on("close", () => { gone = true; });
  try {
    const host: any = await Host.findOne({ reminderPhoneKeyHash: hashPhoneKey(key) })
      .select("_id name cancellationFullRefundDays cancellationHalfRefundDays")
      .lean();
    if (!host) {
      recordMiss(ip);
      return res.status(401).json({ error: "Wrong key" });
    }
    const until = Date.now() + Math.min(MAX_WAIT_S, Math.max(0, Number(req.query.wait) || 0)) * 1000;
    while (!gone) {
      // In /next's order: the booking confirmation before "payment received".
      const text =
        (await nextGuestText(host, clockNow())) ?? (await nextPaidText(host._id, clockNow())) ?? (await nextOutgoingText(host._id, clockNow()));
      if (text) return res.status(200).json({ due: true, ...text });
      if (Date.now() >= until) return res.status(200).json({ due: false, reason: "Nothing to send." });
      await new Promise((r) => setTimeout(r, 1000));
    }
  } catch (error: any) {
    if (!gone) return res.status(500).json({ error: error.message });
  }
});

// A text to the HOST, from the same phone, when a guest sends a booking
// request (host, 2026-12-13: "we are able to send the text auto to the guest"
// — so the phone that already does that can text them too). Free, unlike an
// SMS service, and it needs nothing new on the phone but a second macro that
// asks here every 30 seconds and texts the host's own number, which the
// macro holds itself: TiMag has no phone number for the host, and the answer
// never needs one.
//
// Same key and the same rules as /next. It hands out guests' names and dates
// only, never a phone number or the door code.
//
// No sending-hours limit, unlike guests' reminders: this text goes to the host,
// who asked to know, and a request for tonight sent at 11 PM is exactly the
// one that cannot wait for morning. MacroDroid can hold quiet hours itself.

// Requests older than this are not texted. A macro switched on for the first
// time, or after a week off, would otherwise text the whole backlog.
export const REQUEST_ALERT_WINDOW_MS = 2 * 60 * 60 * 1000;
// TiBook writes one request per stay in a guest's cart, all at once. Waiting
// a few seconds lets them all land so the host gets one text listing them,
// not the first stay alone and the rest in a later text.
export const REQUEST_ALERT_SETTLE_MS = 5 * 1000;
// Stays sent together by one guest: the cart's requests arrive within a second.
const SAME_SEND_MS = 2 * 60 * 1000;

phoneRouter.post("/request-alert", async (req: Request, res: any) => {
  const ip = req.ip ?? "";
  if (tooManyMisses(ip)) return res.status(429).json({ error: "Too many wrong keys. Try again later." });
  const key = bearer(req);
  if (!looksLikePhoneKey(key)) {
    recordMiss(ip);
    return res.status(401).json({ error: "Wrong key" });
  }
  try {
    const host: any = await Host.findOne({ reminderPhoneKeyHash: hashPhoneKey(key) }).select("_id").lean();
    if (!host) {
      recordMiss(ip);
      return res.status(401).json({ error: "Wrong key" });
    }

    const now = clockNow().getTime();
    const waiting: any[] = await BookingRequest.find({
      host: host._id,
      status: "pending",
      hostTextedAt: null,
      createdAt: { $gte: new Date(now - REQUEST_ALERT_WINDOW_MS), $lte: new Date(now - REQUEST_ALERT_SETTLE_MS) },
    })
      .sort({ createdAt: 1 })
      .lean();
    if (waiting.length === 0) return res.status(200).json({ due: false, reason: "No new booking requests." });

    const first = waiting[0];
    const batch = waiting.filter(
      (r) => r.guestPhone === first.guestPhone && new Date(r.createdAt).getTime() - new Date(first.createdAt).getTime() <= SAME_SEND_MS,
    );

    // Claimed as handed out, as /next does: only rows still unclaimed are
    // taken, so a second phone asking at the same moment gets nothing here
    // and its next ask moves on.
    const claimed = await BookingRequest.updateMany(
      { _id: { $in: batch.map((r) => r._id) }, hostTextedAt: null },
      { $set: { hostTextedAt: new Date(now) } },
    );
    if (claimed.modifiedCount === 0) return res.status(200).json({ due: false, reason: "No new booking requests." });

    const rooms: any[] = await Room.find({ _id: { $in: batch.map((r) => r.room) } }).select("name").lean();
    const alert = bookingRequestAlert(
      batch.map((r) => ({ ...r, room: String(r.room) })),
      new Map(rooms.map((r) => [String(r._id), r.name])),
    );
    return res.status(200).json({ due: true, message: alert.text, left: waiting.length - batch.length });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// A text from the bank or Venmo saying money arrived, passed on by the phone
// (host, 2026-12-20). At first it was only saved for the host to confirm in
// TiMag. Since 2026-12-24 it confirms itself when the name fits and the total
// comes out (util/paymentMatch confirmsItself), and since 2026-12-27 also when
// they are one request's, on hold or not (requestConfirmsItself: "We don't need
// to wait. And the guest no need to wait"); anything less plain still waits for
// the tap. The macro passes on any text that says "sent you $" or
// "paid you $", whoever sent it. One that begins "BofA:" confirms itself as the
// bank app's alert does: the host's choice, knowing that anyone can type it
// (2026-12-24, "Confirm by themselves"; util/paymentText, fromBank). Any other,
// such as Venmo's, waits for the tap.
//
// The same macro also passes on the bank app's notifications (host,
// 2026-12-24: "Yes, both"). A payment heard both ways is one payment
// (util/payments, recordPayment). A direct deposit is AirBnB paying the host,
// so it is shown and never matched to a guest.
//
// The body is the text itself, as text/plain: a payer's note holds quotes
// ("JAN 10 TT HOUSE") that would break JSON written by an automation app.
// `at` in the query, when a phone sends it, is when the text arrived, the same
// on every retry.
phoneRouter.post("/payment", express.text({ type: "text/plain", limit: "4kb" }), async (req: Request, res: any) => {
  const ip = req.ip ?? "";
  if (tooManyMisses(ip)) return res.status(429).json({ error: "Too many wrong keys. Try again later." });
  const key = bearer(req);
  if (!looksLikePhoneKey(key)) {
    recordMiss(ip);
    return res.status(401).json({ error: "Wrong key" });
  }
  try {
    const host: any = await Host.findOne({ reminderPhoneKeyHash: hashPhoneKey(key) }).select("_id name calendar").lean();
    if (!host) {
      recordMiss(ip);
      return res.status(401).json({ error: "Wrong key" });
    }
    const text = typeof req.body === "string" ? req.body : typeof req.body?.text === "string" ? req.body.text : "";
    const message = readPhoneMessage(text);
    const { payment } = message;
    // Not stored: whatever it was, it was not a payment, and it may be private.
    if (!payment) return res.status(200).json({ saved: false, reason: "Not a payment received." });
    // Without `at`, today's date used to stand in for it, so a guest who paid
    // the same amount twice in one day was counted once.
    const at = typeof req.query.at === "string" ? req.query.at : "";
    const saved = await recordPayment(host._id, { ...message, payment }, clockNow(), at);
    if (!saved.isNew && !saved.recheck) return res.status(200).json({ saved: true, already: true });
    const tag = `payment-${Date.now()}`;
    if (payment.kind === "deposit") {
      await pushToHost(String(host._id), { ...depositAlert(payment), tag, url: "/mag?open=payments" }, "payments").catch(() => undefined);
      return res.status(200).json({ saved: true });
    }
    // Saved whatever happens to the confirming and the alert: if either
    // fails, the payment is still on the list for the host's tap.
    let confirmed = false;
    try {
      const [guests, payers] = await Promise.all([loadHeldGuests(host, clockNow()), loadPayers(host._id)]);
      const marked = markedFor(payment, await loadHandMarked(host._id, clockNow()), payers);
      // Only in the bank's words: its app, or a text that begins "BofA:".
      const may = message.fromBank && !marked;
      let s = suggestFor(payment, guests, payers);
      const { asked, paid } = await loadAsked(host, clockNow()).catch(() => ({ asked: [], paid: [] }));
      let auto = may && confirmsItself(payment, s, guests) && !anotherAskedTheSame(payment, s, guests, asked);
      if (!auto && may) {
        s = readPayment(payment, guests, payers, asked, paid).suggestion;
        auto = requestConfirmsItself(payment, s, guests, payers, asked, houseClock(clockNow()).today);
      }
      // Heard before the other way and still waiting: news only if it confirms now.
      if (saved.recheck && !auto) return res.status(200).json({ saved: true, already: true });
      let alert = paymentAlert(payment, guests, payers, asked, paid);
      if (marked) alert = { title: alert.title, body: `You already marked ${marked.name}'s payment received. Tap to look.` };
      if (s && auto) {
        const done = await confirmPayment(host, saved.id, { guestId: s.guestId, stayIds: s.stayIds, textGuest: true }, clockNow());
        confirmed = true;
        const guestId = s.guestId;
        const name = withAsked(guests, asked).find((g) => g.id === guestId)?.name ?? "";
        alert = { title: alert.title, body: `Confirmed: ${name}. ${done.willText ? "The phone texts them now." : "No phone to text."}` };
      }
      await pushToHost(String(host._id), { ...alert, tag, url: "/mag?open=payments" }, "payments");
    } catch (error: any) {
      console.error("payment alert:", error?.message ?? error);
    }
    return res.status(200).json({ saved: true, ...(confirmed ? { confirmed: true } : {}) });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// A text from AirBnB, passed on by the phone (host, 2026-12-23): TiMag syncs
// with AirBnB now instead of at the next half hour (util/airbnbTextSync). The
// sync books only what AirBnB's own calendar says, so a faked text can at most
// make TiMag look sooner. text/plain, as /payment, for the same reason.
//
// Also the AirBnB APP's notifications (host, 2026-12-24: "sometimes, the text
// message did not arrive"), from a second macro, labelled as util/airbnbAlertText
// describes. Those are read and checked, and one that says a booking is
// confirmed can enter it. The phone's key is what vouches for them, and its
// macro listens only to the AirBnB app; it posts to ?from=app, so a TEXT,
// which anyone can send the phone, can never pass for one.
phoneRouter.post("/airbnb", express.text({ type: "text/plain", limit: "32kb" }), async (req: Request, res: any) => {
  const ip = req.ip ?? "";
  if (tooManyMisses(ip)) return res.status(429).json({ error: "Too many wrong keys. Try again later." });
  const key = bearer(req);
  if (!looksLikePhoneKey(key)) {
    recordMiss(ip);
    return res.status(401).json({ error: "Wrong key" });
  }
  try {
    const host: any = await Host.findOne({ reminderPhoneKeyHash: hashPhoneKey(key) }).select("_id").lean();
    if (!host) {
      recordMiss(ip);
      return res.status(401).json({ error: "Wrong key" });
    }
    const text = typeof req.body === "string" ? req.body : typeof req.body?.text === "string" ? req.body.text : "";
    // Only the app macro's address says ?from=app (see the comment above).
    const alert = readAirbnbAlert(text, houseClock(clockNow()).today, req.query.from === "app");
    // Not stored, and no sync: it is not AirBnB's, or it is a sign-in code. A
    // guest's message is theirs to word: "what is the passcode for the door?"
    // is a question the host needs, not a code to drop.
    if (!isAirbnbText(text) || (alert.kind !== "message" && isSignInCode(text)))
      return res.status(200).json({ saved: false, syncing: false });
    await saveAlert(host._id, text, alert);
    syncSoon(String(host._id));
    return res.status(200).json({ saved: true, syncing: true });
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
