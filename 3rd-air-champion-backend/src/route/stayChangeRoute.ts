import express, { Request } from "express";
import mongoose from "mongoose";
import { format, parseISO } from "date-fns";
import StayChangeRequest from "../model/stayChangeRequestSchema";
import GuestMessage from "../model/guestMessageSchema";
import Room from "../model/roomSchema";
import Host from "../model/hostSchema";
import { dropUsCountryCode, isFullPhone, phoneRegex } from "../util/usPhone";
import { findGuestStay, hostMessageFor, readStayChange, refundFor } from "../util/stayChange";

// TiBook: a guest asking to move or cancel a stay they have. PUBLIC, like
// /booking-request beside it — the guest has no login, and is known by their
// phone as everywhere else in TiBook.
//
// Each request is also written into the guest's thread in the host's TiBook
// inbox. That inbox is where the host already looks, and its unread badge is
// the nearest thing the house has to a notification; a new screen nobody knew
// to open would leave the guest waiting on a request no one had seen.
//
// What the host can do with a request is /stay-change-host, behind the gate.
const router = express.Router();

// Enough for a guest who changes their mind a few times in an evening; not
// enough to fill the host's inbox from a script.
const PER_PHONE_PER_DAY = 8;

// How long a declined request stays on the guest's stay in TiBook: long enough
// to see the answer, gone before it reads as the stay's permanent state.
const DECLINED_SHOWN_DAYS = 14;

// The earliest "today" anywhere a guest might be: yesterday by UTC. The server
// counts in UTC, and from 4pm in California UTC is already tomorrow — so a
// guest moving their stay to tonight would be told tonight had passed. A day
// of slack lets that through; TiBook's own date box stops anything earlier.
const todayKey = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// The house's own day, for the refund: the policy counts days before check-in
// as the house in California counts them, which is also what the guest's
// TiBook showed them — not UTC, which from 4pm is already tomorrow and would
// drop a guest into a lower tier than they were promised.
const houseToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());

const shape = (r: any) => ({
  id: String(r._id),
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
});

const roomNameOf = async (room: string) =>
  String((await Room.findById(room, { name: 1 }).lean() as any)?.name ?? "");

// Into the guest's thread, as the guest. sender is pinned here, never read from
// the body — the same rule as route/guestMessageRoute.
const tellHost = (host: string, guestName: string, guestPhone: string, body: string) =>
  new GuestMessage({ host, guestName, guestPhone, sender: "guest", body, readByHost: false, readByGuest: true }).save();

router.post("/create", async (req: Request, res: any) => {
  const host = String(req.body?.host ?? "");
  const guestPhone = dropUsCountryCode(String(req.body?.guestPhone ?? "")).trim();
  if (!mongoose.isValidObjectId(host) || !guestPhone) return res.status(400).json({ error: "host and guestPhone are required" });
  // A whole number (util/usPhone, isFullPhone): a few digits find somebody.
  if (!isFullPhone(guestPhone)) return res.status(400).json({ error: "Please enter your whole phone number" });
  if (!mongoose.isValidObjectId(String(req.body?.room ?? ""))) return res.status(400).json({ error: "Which stay is this about?" });

  const read = readStayChange(req.body, todayKey());
  if (!read.ok) return res.status(400).json({ error: read.error });
  const r = read.value;

  try {
    const stay = await findGuestStay(host, guestPhone, r.stayDate, r.room);
    if (!stay) return res.status(404).json({ error: "We couldn't find that stay for this number." });

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recent = await StayChangeRequest.countDocuments({
      host,
      guestPhone: { $regex: phoneRegex(guestPhone) },
      createdAt: { $gte: since },
    });
    if (recent >= PER_PHONE_PER_DAY) return res.status(429).json({ error: "That's a lot of changes for one day. Please message us instead." });

    // One open request per stay. A guest who asks to move it, then asks to
    // cancel it instead, means the second — the host should not have to work
    // out which of two open requests still stands.
    await StayChangeRequest.updateMany(
      { host, guestPhone: { $regex: phoneRegex(guestPhone) }, stayDate: r.stayDate, room: r.room, status: "pending" },
      { status: "withdrawn" }
    );

    const saved = await new StayChangeRequest({
      host,
      guestName: stay.guestName || "Guest",
      guestPhone,
      ...r,
      status: "pending",
    }).save();

    const policy: any = await Host.findById(host, { cancellationFullRefundDays: 1, cancellationHalfRefundDays: 1 }).lean();
    const refund = refundFor(r.stayDate, houseToday(), policy?.cancellationFullRefundDays, policy?.cancellationHalfRefundDays);
    await tellHost(host, saved.guestName, guestPhone, hostMessageFor(r, await roomNameOf(r.room), refund, stay.total));
    res.status(200).json(shape(saved));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// The guest's open requests, and the ones the host turned down lately, so
// TiBook can mark each stay. Same phone gate as /booking-request/get/guest.
router.post("/guest", async (req: Request, res: any) => {
  const host = String(req.body?.host ?? "");
  const phone = String(req.body?.phone ?? "").trim();
  if (!mongoose.isValidObjectId(host) || !isFullPhone(phone)) return res.status(200).json([]);
  try {
    const since = new Date(Date.now() - DECLINED_SHOWN_DAYS * 24 * 60 * 60 * 1000);
    const rows = await StayChangeRequest.find({
      host,
      guestPhone: { $regex: phoneRegex(phone) },
      $or: [{ status: "pending" }, { status: "declined", updatedAt: { $gte: since } }],
    })
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json(rows.map(shape));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// The guest taking a request back. Only a pending one, and only their own:
// what the host already answered stays as it was.
router.post("/withdraw", async (req: Request, res: any) => {
  const host = String(req.body?.host ?? "");
  const phone = String(req.body?.phone ?? "").trim();
  const id = String(req.body?.id ?? "");
  if (!mongoose.isValidObjectId(host) || !mongoose.isValidObjectId(id) || !isFullPhone(phone))
    return res.status(400).json({ error: "host, phone and id are required" });
  try {
    const row: any = await StayChangeRequest.findOneAndUpdate(
      { _id: id, host, guestPhone: { $regex: phoneRegex(phone) }, status: "pending" },
      { status: "withdrawn" },
      { new: true }
    );
    if (!row) return res.status(404).json({ error: "There's no open request to withdraw." });
    // The host may already be reading the first message; this one tells them
    // to stop.
    const what = row.kind === "cancel" ? "cancellation request" : "change request";
    await tellHost(
      host,
      row.guestName,
      row.guestPhone,
      `Never mind my ${what} for ${format(parseISO(row.stayDate), "MMM d")} — I'm keeping the stay as booked.`
    );
    res.status(200).json(shape(row));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
