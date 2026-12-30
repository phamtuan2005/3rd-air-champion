import express, { Request } from "express";
import mongoose from "mongoose";
import Host from "../model/hostSchema";
import Room from "../model/roomSchema";
import AirbnbText from "../model/airbnbTextSchema";
import { requireManager } from "../middleware/requireManager";
import CancelledStay from "../model/cancelledStaySchema";
import Charge from "../model/chargeSchema";
import { AlertError, addFromAlert, freeFromAlert, putStayBack, removeCancelled, setAlertGuests, setCancellationFee } from "../util/airbnbAlerts";
import { endOf } from "../util/cancelledStays";
import { houseToday } from "../util/houseNights";

// TiMag's list of AirBnB alerts (To Do → AirBnB). Behind the JWT gate and
// requireManager: TiBook signs in too, and these are guests' own messages.

const router = express.Router();
router.use(requireManager as any);

// What needs nothing stays readable for two days, so the host can see that an
// alert did arrive and what came of it.
const RECENT_MS = 2 * 24 * 60 * 60 * 1000;
// A cancellation's note longer: AirBnB pays days later, and only then does the
// host know whether the fee is right. After that it is in Guest charges.
const FEE_NOTE_MS = 7 * 24 * 60 * 60 * 1000;

const safe =
  (fn: (req: Request, res: any, host: any) => Promise<unknown>) =>
  async (req: Request, res: any) => {
    try {
      if (req.params.id && !mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Unknown alert" });
      const host: any = await Host.findById((req as any).user.hostId).select("_id calendar airbnbGuestId").lean();
      if (!host) return res.status(404).json({ error: "Host not found" });
      await fn(req, res, host);
    } catch (err: any) {
      if (err instanceof AlertError) return res.status(409).json({ error: err.message });
      console.error("AirBnB alert route:", err?.message ?? err);
      if (!res.headersSent) res.status(500).json({ error: "That did not work. Try again in a moment." });
    }
  };

router.get("/", safe(async (_req, res, host) => {
  const [rows, rooms] = await Promise.all([
    AirbnbText.find({
      host: host._id,
      // Rows from before the check existed have no headline and nothing to say.
      $or: [
        { state: { $in: ["open", "checking"] }, dismissed: { $ne: true } },
        { state: "done", headline: { $ne: "" }, dismissed: { $ne: true }, createdAt: { $gte: new Date(Date.now() - RECENT_MS) } },
        { state: "done", hasFee: true, dismissed: { $ne: true }, createdAt: { $gte: new Date(Date.now() - FEE_NOTE_MS) } },
      ],
    }).sort({ createdAt: -1 }).limit(60).lean(),
    Room.find({ host: host._id, active: true }).select("_id name").sort({ name: 1 }).lean(),
  ]);
  const kept = new Map(
    ((await CancelledStay.find({ _id: { $in: (rows as any[]).map((a) => a.stay).filter(Boolean) } })
      .select("payout startDate nights stopped restored")
      .lean()) as any[]).map((s) => [String(s._id), s]),
  );
  // As it is now: it can be changed or deleted in Guest charges too.
  const fees = new Map(
    ((await Charge.find({ host: host._id, _id: { $in: (rows as any[]).filter((a) => a.hasFee).map((a) => a._id) } }).select("amount").lean()) as any[]).map(
      (c) => [String(c._id), c.amount as number],
    ),
  );
  const today = houseToday();
  const canPutBack = (a: any) => {
    const s = a.stay && kept.get(String(a.stay));
    return (a.state === "open" || a.state === "done") && !!s && s.stopped && !s.restored && endOf(s) > today;
  };
  res.status(200).json({
    alerts: (rows as any[]).map((a) => ({
      id: String(a._id),
      kind: a.kind,
      state: a.state,
      headline: a.headline || a.title || "AirBnB alert",
      detail: a.detail,
      // The guest's own words, or AirBnB's.
      words: a.body,
      guest: a.guest,
      guests: a.guests,
      room: a.room ? String(a.room) : "",
      listing: a.listing,
      startDate: a.startDate,
      nights: a.nights,
      canAdd: (a.state === "open" || a.state === "checking") && a.canAdd,
      // TiMag put it on the calendar, and AirBnB's calendar has not said so yet.
      canFree: !!a.entered && (a.state === "checking" || a.state === "open"),
      // A cancellation: still on the calendar, or off it and what it counts for
      // in the profit. `payout` is what the stay itself was going to pay, 0
      // when TiMag never had it.
      canRemove: a.state === "open" && !!a.canRemove,
      canPutBack: canPutBack(a),
      hasFee: !!a.hasFee,
      fee: fees.get(String(a._id)) ?? 0,
      payout: (a.stay && kept.get(String(a.stay))?.payout) || 0,
      receivedAt: a.createdAt,
    })),
    rooms: (rooms as any[]).map((r) => ({ id: String(r._id), name: r.name })),
  });
}));

router.post("/:id/add", safe(async (req, res, host) => {
  const { room, startDate, nights, guest, guests } = req.body ?? {};
  const start = String(startDate ?? "");
  if (typeof room !== "string" || !mongoose.isValidObjectId(room)) return res.status(400).json({ error: "Pick a room." });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(Date.parse(`${start}T00:00:00Z`)))
    return res.status(400).json({ error: "Pick the check-in day." });
  if (!Number.isInteger(nights) || nights < 1 || nights > 90) return res.status(400).json({ error: "Say how many nights." });
  await addFromAlert(host, req.params.id, {
    room,
    startDate: start,
    nights,
    guest: String(guest ?? "").trim().slice(0, 60),
    guests: Number.isInteger(guests) && guests >= 1 && guests <= 10 ? guests : 1,
  });
  res.status(200).json({ ok: true });
}));

// They were only asking: the night TiMag filled from the alert is free again.
router.post("/:id/free", safe(async (req, res, host) => {
  await freeFromAlert(host, req.params.id);
  res.status(200).json({ ok: true });
}));

router.post("/:id/guests", safe(async (req, res, host) => {
  const guests = req.body?.guests;
  if (!Number.isInteger(guests) || guests < 1 || guests > 10) return res.status(400).json({ error: "Say how many guests." });
  await setAlertGuests(host, req.params.id, guests);
  res.status(200).json({ ok: true });
}));

// A cancellation TiMag was not certain about: the host says it is this stay.
router.post("/:id/remove", safe(async (req, res, host) => {
  await removeCancelled(host, req.params.id);
  res.status(200).json({ ok: true });
}));

// What AirBnB paid for a cancellation, 0 for nothing. Cents and all: they are
// the real figure.
router.post("/:id/fee", safe(async (req, res, host) => {
  // A number and nothing else: "" would read as 0, and 0 takes the fee out.
  const said = req.body?.amount;
  const amount = typeof said === "number" ? Math.round(said * 100) / 100 : NaN;
  if (!Number.isFinite(amount) || amount < 0 || amount > 20_000) return res.status(400).json({ error: "Type what AirBnB paid you." });
  await setCancellationFee(host, req.params.id, amount);
  res.status(200).json({ ok: true });
}));

// They are coming after all.
router.post("/:id/restore", safe(async (req, res, host) => {
  await putStayBack(host, req.params.id);
  res.status(200).json({ ok: true });
}));

// Also a line under "Checked lately", swiped away (host, 2026-12-24: "swipe
// left to show delete button"). And one still being checked, whose card is up
// from the start: the check writes only to an alert that is still waiting.
router.post("/:id/dismiss", safe(async (req, res, host) => {
  // "It is right, hide this" on a stay TiMag put in: gone from the list, but
  // still watched until AirBnB's calendar has it, in case its dates differ.
  const hidden = await AirbnbText.findOneAndUpdate(
    { _id: req.params.id, host: host._id, state: "checking", entered: true },
    { $set: { dismissed: true } },
  );
  if (hidden) return res.status(200).json({ ok: true });
  const a = await AirbnbText.findOneAndUpdate(
    { _id: req.params.id, host: host._id, state: { $in: ["open", "checking", "done"] } },
    { $set: { state: "done", dismissed: true, canAdd: false, canRemove: false } },
  );
  if (!a) throw new AlertError("This one was already handled.");
  res.status(200).json({ ok: true });
}));

export default router;
