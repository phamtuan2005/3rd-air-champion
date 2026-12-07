import express, { Request } from "express";
import mongoose from "mongoose";
import StayChangeRequest from "../model/stayChangeRequestSchema";
import { requireManager } from "../middleware/requireManager";

// The host's side of a guest's change or cancel request (route/stayChangeRoute
// is the guest's). Behind the JWT gate AND requireManager: TiBook holds a valid
// token too, and the list names every guest who asked, with their phone.
//
// The host is taken from the token, never the body, so one house can never
// read or answer another's.
const router = express.Router();
router.use(requireManager as any);

router.get("/", async (req: Request, res: any) => {
  const hostId = (req as any).user.hostId;
  try {
    // Open requests, and the last month's answered ones so the host can see
    // what they did. Withdrawn ones are left out: the guest's own message in
    // the inbox already says they took it back.
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const rows = await StayChangeRequest.find({
      host: hostId,
      $or: [{ status: "pending" }, { status: { $in: ["done", "declined"] }, updatedAt: { $gte: since } }],
    })
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json(
      rows.map((r: any) => ({
        id: String(r._id),
        guestName: r.guestName,
        guestPhone: r.guestPhone,
        kind: r.kind,
        stayDate: r.stayDate,
        room: String(r.room),
        duration: r.duration,
        newDate: r.newDate,
        newDuration: r.newDuration,
        note: r.note,
        status: r.status,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      }))
    );
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// The host marking a request answered. "done" once they have moved or
// cancelled the stay in the calendar themselves; "declined" when they cannot.
// This changes nothing on the calendar — the host does that, as for any stay.
router.patch("/status", async (req: Request, res: any) => {
  const hostId = (req as any).user.hostId;
  const id = String(req.body?.id ?? "");
  const status = String(req.body?.status ?? "");
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: "id is required" });
  if (!["pending", "done", "declined"].includes(status))
    return res.status(400).json({ error: "status must be pending, done or declined" });
  try {
    // A withdrawn request is the guest's decision, so it cannot be reopened here.
    const row = await StayChangeRequest.findOneAndUpdate(
      { _id: id, host: hostId, status: { $ne: "withdrawn" } },
      { status },
      { new: true }
    );
    if (!row) return res.status(404).json({ error: "Request not found" });
    res.status(200).json({ id: String(row._id), status: row.status });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
