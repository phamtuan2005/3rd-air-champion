import express, { Request } from "express";
import mongoose from "mongoose";
import Host from "../model/hostSchema";
import Room from "../model/roomSchema";
import AirbnbText from "../model/airbnbTextSchema";
import { requireManager } from "../middleware/requireManager";
import { AlertError, addFromAlert, freeFromAlert, setAlertGuests } from "../util/airbnbAlerts";

// TiMag's list of AirBnB alerts (To Do → AirBnB). Behind the JWT gate and
// requireManager: TiBook signs in too, and these are guests' own messages.

const router = express.Router();
router.use(requireManager as any);

// What needs nothing stays readable for two days, so the host can see that an
// alert did arrive and what came of it.
const RECENT_MS = 2 * 24 * 60 * 60 * 1000;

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
      ],
    }).sort({ createdAt: -1 }).limit(60).lean(),
    Room.find({ host: host._id, active: true }).select("_id name").sort({ name: 1 }).lean(),
  ]);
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
    { $set: { state: "done", dismissed: true, canAdd: false } },
  );
  if (!a) throw new AlertError("This one was already handled.");
  res.status(200).json({ ok: true });
}));

export default router;
