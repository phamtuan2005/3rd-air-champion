import express, { Request, Response } from "express";
import mongoose from "mongoose";
import Room from "../model/roomSchema";
import { lookupAirbnbHistory } from "../util/airbnbHistory";
import { guestCreditsOf, unusedCredit } from "../util/guestCredit";
import { sendGraphQLRequest } from "./util/sendToGraphQL";
import BookingRequest from "../model/bookingRequestSchema";
import { authenticateToken } from "../middleware/authenticateJWT";
import { isManager, isTiBook, requireManager } from "../middleware/requireManager";
import { scrubBookingRequests } from "../util/tibookScrub";
import { isFullPhone } from "../util/usPhone";
import { withStayCodes } from "../util/stayCodes";
import { howToPay } from "../util/howToPay";

const router = express.Router();

// This router sits in front of the JWT gate so a guest with no login can send a
// request. Three of its routes are the host's, though, and they were in front
// of the gate too: every request's name, phone and notes, and changing or
// deleting any request, for anyone who sent a host id (2026-12-20). They sign
// in now, and each acts on the signed-in host's own requests only.
const signedIn = authenticateToken as any;
const managerOnly = requireManager as any;

/** The request, if it is this host's; null otherwise. */
const ownRequest = async (req: Request, id: unknown) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const hostId = (req as any).user?.hostId;
  return BookingRequest.findOne({ _id: String(id), host: hostId }).select("_id").lean();
};

router.post("/create", async (req: Request, res: any) => {
  const { host, guestName, guestPhone, date, room, duration, numberOfGuests, notes, messagingApp, messagingId } = req.body;

  const query = `
    mutation CreateBookingRequest($host: String!, $guestName: String!, $guestPhone: String!, $date: Date!, $room: String!, $duration: Int!, $numberOfGuests: Int!, $notes: String, $messagingApp: String, $messagingId: String) {
      createBookingRequest(host: $host, guestName: $guestName, guestPhone: $guestPhone, date: $date, room: $room, duration: $duration, numberOfGuests: $numberOfGuests, notes: $notes, messagingApp: $messagingApp, messagingId: $messagingId) {
        id
        host
        guestName
        guestPhone
        date
        room
        duration
        numberOfGuests
        status
        notes
        createdAt
        updatedAt
      }
    }`;

  sendGraphQLRequest(query, { host, guestName, guestPhone, date, room, duration, numberOfGuests, notes, messagingApp, messagingId })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.createBookingRequest);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

// The host's list in TiMag, and TiBook's login for the holds it paints as
// taken — with nobody's name or phone (util/tibookScrub).
router.post("/get/host", signedIn, async (req: Request, res: any) => {
  const { hostId } = req.body;
  const user = (req as any).user;
  const tibook = isTiBook(user);
  if (!tibook && !(isManager(user) && String(hostId) === String(user.hostId)))
    return res.status(401).json({ error: "This is for the host's account only" });

  const query = `
    query BookingRequestsByHost($hostId: String!) {
      bookingRequestsByHost(hostId: $hostId) {
        id
        host
        guestName
        guestPhone
        date
        room
        duration
        numberOfGuests
        status
        notes
        messagingApp
        messagingId
        createdAt
        updatedAt
      }
    }`;

  sendGraphQLRequest(query, { hostId })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      const list = result.data.bookingRequestsByHost;
      res.status(200).json(tibook ? scrubBookingRequests(list) : list);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

router.put("/update/status", signedIn, managerOnly, async (req: Request, res: any) => {
  const { id, status } = req.body;
  if (!(await ownRequest(req, id))) return res.status(404).json({ error: "No such request" });

  const query = `
    mutation UpdateBookingRequest($id: String!, $status: String!) {
      updateBookingRequest(_id: $id, status: $status) {
        id
        host
        guestName
        guestPhone
        date
        room
        duration
        numberOfGuests
        status
        notes
        createdAt
        updatedAt
      }
    }`;

  sendGraphQLRequest(query, { id, status })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.updateBookingRequest);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

router.post("/get/guest", async (req: Request, res: any) => {
  const { hostId, phone } = req.body;
  // A whole number, or nothing (util/usPhone, isFullPhone).
  if (!isFullPhone(phone)) return res.status(200).json([]);

  const query = `
    query BookingRequestsByGuest($hostId: String!, $phone: String!) {
      bookingRequestsByGuest(hostId: $hostId, phone: $phone) {
        id
        guestName
        guestPhone
        date
        room
        duration
        numberOfGuests
        status
        notes
        createdAt
      }
    }`;

  sendGraphQLRequest(query, { hostId, phone })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.bookingRequestsByGuest);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

router.post("/guest-by-phone", async (req: Request, res: any) => {
  const { host, phone } = req.body;
  if (!isFullPhone(phone)) return res.status(200).json(null);

  const query = `
    query GuestByPhone($host: String!, $phone: String!) {
      guestByPhone(host: $host, phone: $phone) {
        id
        name
        phone
        loyaltyDiscountPerNight
        pricing {
          id
          price
          room
        }
      }
    }`;

  sendGraphQLRequest(query, { host, phone })
    .then(async (result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      const guest = result.data.guestByPhone;
      // Their credit, so TiBook can tell them it is there. Same phone gate as
      // the agreed rates above: nothing a stranger with the number learns
      // beyond what this already answered.
      // Only what is still owed: credits marked used are the host's record,
      // not something to show the guest.
      const own = guest?.id ? await guestCreditsOf(guest.id).catch(() => null) : null;
      const open = unusedCredit(own?.credits ?? []);
      res.status(200).json(guest ? { ...guest, creditLeft: open.total, creditNote: open.note } : guest);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

// TiBook: a guest who stayed here through AirBnB, welcomed back as one
// (host, 2026-11-22). Guests who found the house on AirBnB now come back and
// book on TiBook, and TiBook greeted them as strangers.
//
// Public like /guest-by-phone above, which already answers to a phone number
// alone. Only a sure match counts — the first name AND the phone's last four
// digits (util/airbnbHistory); a name with no phone on record is for the host
// to judge in TiMag, not for TiBook to tell a guest. And it says only how many
// stays, how many nights, which rooms and the MONTH of the first — what the
// welcome card counts (a returning guest's "1 stay · with us since December"
// left out her AirBnB stays, host 2026-11-22). Never a stay's dates, which
// say when somebody was away from home.
router.post("/airbnb-welcome", async (req: Request, res: any) => {
  const host = String(req.body?.host ?? "");
  const name = String(req.body?.name ?? "").trim();
  const phone = String(req.body?.phone ?? "").trim();
  if (!mongoose.isValidObjectId(host) || !name || !phone)
    return res.status(200).json({ stays: 0, nights: 0, since: "", rooms: [] });
  try {
    const stays = (await lookupAirbnbHistory(host, name, phone)).filter((s) => s.matchedBy === "phone");
    const ids = [...new Set(stays.map((s) => s.roomId))];
    const named = await Room.find({ _id: { $in: ids.filter((id) => mongoose.isValidObjectId(id)) } }, { name: 1 }).lean();
    const nameOf = new Map(named.map((r: any) => [String(r._id), String(r.name ?? "")]));
    res.status(200).json({
      stays: stays.length,
      nights: stays.reduce((n, s) => n + s.nights, 0),
      // yyyy-MM of the first stay; stays come newest first.
      since: stays.length ? stays[stays.length - 1].start.slice(0, 7) : "",
      rooms: ids.map((id) => nameOf.get(id) ?? "").filter(Boolean),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/get/guest/calendar", async (req: Request, res: any) => {
  const { calendarId, phone } = req.body;
  if (!isFullPhone(phone)) return res.status(200).json([]);

  const query = `
    query CalendarBookingsByGuest($calendarId: String!, $phone: String!) {
      calendarBookingsByGuest(calendarId: $calendarId, phone: $phone) {
        id
        guestName
        date
        room
        duration
        numberOfGuests
        status
        createdAt
        fees {
          label
          amount
        }
        expectedPayDate
        total
      }
    }`;

  sendGraphQLRequest(query, { calendarId, phone })
    .then(async (result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // The address and, near the date, the door and room codes, on this
      // guest's own stays: TiBook no longer gets them with the house
      // (util/stayCodes).
      res.status(200).json(await withStayCodes(calendarId, phone, result.data.calendarBookingsByGuest ?? []));
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

// TiBook's Pay button: what this guest still owes on the stays held for them,
// and where to send it (util/howToPay). Public like the stays above, which
// already answer the same number with the same prices. null when nothing is
// held under it, so the host's Venmo goes to guests with something to pay and
// not to anyone who asks.
router.post("/to-pay", async (req: Request, res: any) => {
  const { hostId, phone } = req.body;
  if (!mongoose.isValidObjectId(hostId) || !isFullPhone(phone)) return res.status(200).json(null);
  try {
    res.status(200).json(await howToPay(String(hostId), String(phone)));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/delete", signedIn, managerOnly, async (req: Request, res: any) => {
  const { id } = req.body;
  if (!(await ownRequest(req, id))) return res.status(404).json({ error: "No such request" });

  const query = `
    mutation DeleteBookingRequest($id: String!) {
      deleteBookingRequest(_id: $id)
    }`;

  sendGraphQLRequest(query, { id })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.deleteBookingRequest);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

export default router;
