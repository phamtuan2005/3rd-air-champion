import BookingRequest from "../model/bookingRequestSchema";
import { dropUsCountryCode } from "./usPhone";
import { dealForRequest, dealNote } from "./lastMinuteDeal";
import { keyOf } from "./houseNights";
import { alertNewBookingRequest } from "./pushAlert";
import { autoBookRequest } from "./autoBookRequest";

export interface NewBookingRequest {
  host: string;
  guestName: string;
  guestPhone: string;
  /** The first night, yyyy-MM-dd. */
  date: string;
  room: string;
  duration: number;
  numberOfGuests: number;
  notes?: string;
}

// The one way a booking request is written, whoever sends it: TiBook's form
// and TT (through the createBookingRequest mutation) and the connector AI
// assistants book through (route/assistantRoute). The host's Requests screen
// must see the same thing from all of them.
//
// `source` says which door it came through. It is set by the server, never
// taken from the caller: the GraphQL mutation has no argument for it, so a
// TiBook request cannot claim to be anything else.
export const createBookingRequest = async (r: NewBookingRequest, source = "") => {
  // Stored without a +1, as every guest phone is (util/usPhone).
  const guestPhone = dropUsCountryCode(r.guestPhone);
  // The same stay asked for again, still pending, returns the request already
  // there rather than a second copy — as the mutation always has.
  const existing = await BookingRequest.findOne({
    host: r.host,
    guestPhone,
    date: new Date(r.date),
    room: r.room,
    duration: r.duration,
    numberOfGuests: r.numberOfGuests,
    status: "pending",
  });
  if (existing) return existing;

  // A request for a room's last-minute night says so, so whoever confirms it
  // charges the price that was offered. Looked up here, never taken from the
  // caller, so a guest cannot write themselves a deal.
  // keyOf, not String(r.date): TiBook's form and TT come through the GraphQL
  // mutation, whose Date scalar hands over a Date object, and String() of that
  // reads "Sat Dec 12 ...", which matched no deal night. Only the assistant
  // connector passed a plain string, so only its requests carried the note.
  const deal = await dealForRequest(r.host, r.room, keyOf(r.date)).catch(() => null);
  const notes = [r.notes ?? "", deal ? dealNote(deal.price, deal.night) : ""].filter(Boolean).join("\n");

  const saved: any = await new BookingRequest({
    host: r.host,
    guestName: r.guestName,
    guestPhone,
    date: r.date,
    room: r.room,
    duration: r.duration,
    numberOfGuests: r.numberOfGuests,
    status: "pending",
    notes,
    source,
  }).save();

  // Booked straight away when the room is free (util/autoBookRequest, host
  // 2026-12-17). Awaited, so the alert below can say "booked" rather than
  // "new request"; it never throws at the guest — a request it cannot book is
  // left pending for the host, exactly as before.
  const auto = await autoBookRequest(saved).catch((error: any) => ({ booked: false, reason: String(error?.message ?? error) }));
  if (auto.booked) saved.status = "confirmed";
  else if (auto.reason !== "switched off") console.log(`[auto-book] request ${saved._id} left for the host: ${auto.reason}`);

  // Tell the host's phone. Only a NEW request: the same stay asked for again
  // returned above without a second buzz. Fire and forget — the guest's
  // request is saved whether or not the alert goes out.
  alertNewBookingRequest({
    booked: auto.booked,
    host: String(saved.host),
    guestPhone,
    guestName: saved.guestName,
    date: saved.date,
    duration: saved.duration,
    numberOfGuests: saved.numberOfGuests,
    room: String(saved.room),
  });
  return saved;
};
