import BookingRequest from "../model/bookingRequestSchema";
import Guest from "../model/guestSchema";
import Room from "../model/roomSchema";
import { keyOf } from "./houseNights";
import { textablePhone } from "./reminderPhone";
import { tibookPublicOrigin } from "./tibookPublicOrigin";
import { confirmationForBookings } from "../shared/generated/util/confirmationText";
import { welcomeMessage } from "../shared/generated/util/welcomeMessage";

// The texts a guest is owed once the server has booked their request
// (util/autoBookRequest), handed to the host's phone one at a time by the
// same /next its reminders come from (route/reminderPhoneRoute), so MacroDroid
// needs no new macro: it already sends whatever /next gives it.
//
// For a guest new to the house, two texts, in this order (host, 2026-12-17:
// "for the new guests, there are actually 2 messages"): the welcome, then the
// booking confirmation. A guest the house knows gets the confirmation only.
//
// Any hour, unlike the reminders: the guest has just pressed Send and is
// waiting for an answer (host, 2026-12-17, "Right away, any hour").

// Older than this, a confirmation is no longer news: a phone switched off for
// a weekend should not text Friday's guests on Monday. The host still sees
// every booking in TiMag and can text it from there.
export const GUEST_TEXT_WINDOW_MS = 24 * 60 * 60 * 1000;
// TiBook writes one request per stay in a guest's cart, all at once. Waiting
// a few seconds lets them all land and be booked, so the guest gets one
// confirmation listing every stay, not a text per stay.
export const GUEST_TEXT_SETTLE_MS = 5 * 1000;
// Stays sent together by one guest: the cart's requests arrive within a second.
const SAME_SEND_MS = 2 * 60 * 1000;

interface HostForTexts {
  _id: any;
  name?: string;
  cancellationFullRefundDays?: number;
  cancellationHalfRefundDays?: number;
}

export interface GuestText {
  phone: string;
  message: string;
  left: number;
}

/** The next welcome or confirmation, claimed for sending, or null. */
export const nextGuestText = async (host: HostForTexts, now: Date): Promise<GuestText | null> => {
  const t = now.getTime();
  const waiting: any[] = await BookingRequest.find({
    host: host._id,
    "autoBook.at": { $ne: null },
    "autoBook.confirmTextedAt": null,
    createdAt: { $gte: new Date(t - GUEST_TEXT_WINDOW_MS), $lte: new Date(t - GUEST_TEXT_SETTLE_MS) },
  })
    .sort({ createdAt: 1 })
    .lean();
  if (waiting.length === 0) return null;

  const first = waiting[0];
  const batch = waiting.filter(
    (r) =>
      String(r.autoBook.guest) === String(first.autoBook.guest) &&
      new Date(r.createdAt).getTime() - new Date(first.createdAt).getTime() <= SAME_SEND_MS,
  );
  const ids = batch.map((r) => r._id);
  const guest: any = await Guest.findById(first.autoBook.guest).select("name phone pricing").lean();
  const name = guest?.name ?? first.guestName;
  const phone = textablePhone(guest?.phone ?? first.guestPhone);
  const sender = host.name;
  const isNew = batch.some((r) => r.autoBook.newGuest);

  // Claimed as handed out, as /request-alert does: only rows still unclaimed
  // are taken, so two asks at once never send the same text twice.
  if (isNew && batch.some((r) => !r.autoBook.welcomeTextedAt)) {
    const claimed = await BookingRequest.updateMany(
      { _id: { $in: ids }, "autoBook.welcomeTextedAt": null },
      { $set: { "autoBook.welcomeTextedAt": now } },
    );
    if (claimed.modifiedCount > 0) {
      // Their rates as written when they were added: each room's default, in
      // the house's room order, as the host's own Add Guest welcome lists them.
      const rooms: any[] = await Room.find({ host: host._id, active: true }).select("_id name").lean();
      const rateOf = new Map((guest?.pricing ?? []).map((p: any) => [String(p.room), Number(p.price)]));
      const rates = rooms
        .filter((r) => rateOf.has(String(r._id)))
        .map((r) => ({ room: r.name as string, price: rateOf.get(String(r._id)) as number }));
      return {
        phone,
        message: welcomeMessage({ guestName: name, rates, bookUrl: `${tibookPublicOrigin()}/book`, sender, firstStay: true }),
        // The confirmation is still to come.
        left: waiting.length,
      };
    }
  }

  const claimed = await BookingRequest.updateMany(
    { _id: { $in: ids }, "autoBook.confirmTextedAt": null },
    { $set: { "autoBook.confirmTextedAt": now } },
  );
  if (claimed.modifiedCount === 0) return null;
  const rooms: any[] = await Room.find({ _id: { $in: batch.map((r) => r.room) } }).select("name").lean();
  const roomName = new Map(rooms.map((r) => [String(r._id), r.name as string]));
  const message = confirmationForBookings(
    name,
    batch.map((r) => ({
      startDate: keyOf(r.date),
      duration: r.duration,
      roomName: roomName.get(String(r.room)) ?? "Room",
      pricePerNight: r.autoBook.price,
      fees: r.autoBook.fees ?? [],
    })),
    {
      creditUsed: batch.reduce((s, r) => s + (Number(r.autoBook.creditUsed) || 0), 0),
      // TiMag's Book Rooms says "Your additional bookings"; a first-time guest
      // has no bookings for these to be additional to.
      lead: isNew ? "Your bookings" : "Your additional bookings",
      sender,
      cancellationFullRefundDays: host.cancellationFullRefundDays,
      cancellationHalfRefundDays: host.cancellationHalfRefundDays,
      now,
    },
  );
  return { phone, message, left: waiting.length - batch.length };
};
