import express, { Request } from "express";
import mongoose from "mongoose";
import Guest from "../model/guestSchema";
import { isFullPhone, phoneRegex } from "../util/usPhone";
import { loadGuestStatement, statementYear } from "../util/guestStatement";

// TiBook: a guest reading their own year with the house — every stay, charge
// and credit, and the total (util/guestStatement). PUBLIC, like
// /booking-request/get/guest/calendar, which already answers a phone number
// with that guest's stays and what each cost; this is the same stays added up.
// Nothing comes back that the guest's own "Your Bookings" does not already
// show them, except their charges and used credits — their own bills.
//
// No ids go back: room names, dates and amounts only. A number with no guest
// behind it gets an empty answer, the same as an unknown number gets no stays.
//
// The host's side — every guest, any year — is /guest-statement-host, behind
// the gate.
const router = express.Router();

router.post("/mine", async (req: Request, res: any) => {
  const host = String(req.body?.host ?? "");
  const phone = String(req.body?.phone ?? "").trim();
  const year = statementYear(req.body?.year);
  if (!mongoose.isValidObjectId(host)) return res.status(400).json({ error: "Which house?" });
  if (year == null) return res.status(400).json({ error: "Which year?" });
  // Seven digits at least: a shorter fragment would match somebody's number
  // by its middle, since the phone match is unanchored (util/usPhone). Seven
  // still matched a number by its last seven, so a whole number now
  // (isFullPhone, 2026-12-20).
  if (!isFullPhone(phone)) return res.status(200).json(null);
  try {
    const guest: any = await Guest.findOne({ host, phone: { $regex: phoneRegex(phone) } })
      .select("_id")
      .lean();
    if (!guest) return res.status(200).json(null);
    res.status(200).json(await loadGuestStatement(host, String(guest._id), year));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
