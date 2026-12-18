import { aliasNamesGuest, last4OfDescription } from "./airbnbHistory";
import { shiftKey } from "./arrivingGuests";

// Is the stay arriving in a room a RETURNING guest's?
//
// For TiWork: a returning guest finds a treat in the room, and the cleaner is
// the one who puts it there. The host asked for it on the cleaner's own screen
// (2026-12-18: "very important for the cleaners") because a treat only the
// host remembers is a treat nobody sets out.
//
// The evidence is the guest's own earlier stays, the same evidence TiMag's
// "↩ 3 stays" badge counts. Not `guest.returning`: that is a hand-set flag the
// guest list sets on everyone it adds, so it says nothing about whether this
// person has ever actually slept here (see DefaultRateGuestsModal).
//
// Who counts as the same person follows the rules TiMag already uses:
// - A house guest: the same guest record, plus their AirBnB stays from before
//   they booked direct, but only the sure ones where the first name AND the
//   phone's last four agree (util/airbnbHistory). A name-only "maybe" never
//   adds to TiMag's count, so it does not put out snacks either.
// - An AirBnB stay (the "AirBnB" placeholder guest): the same alias, as
//   TiMag's RebookCount counts it. When both stays carry the phone's last
//   four and they differ, it is a different person with the same first name.
//
// Pure: the Day query lives in arrivalsLookup, so this can be tested without a
// database.

export interface StayStart {
  guestId: string;
  alias: string;
  // The AirBnB feed's text, where the last four of the phone live. "" for a
  // house booking.
  description: string;
  start: string; // first night, yyyy-MM-dd
  lastNight: string; // yyyy-MM-dd
}

export interface GuestIdentity {
  name: string;
  phone: string;
}

const last4OfPhone = (phone: string) => {
  const d = String(phone ?? "").replace(/\D/g, "");
  return d.length >= 4 ? d.slice(-4) : "";
};

const sameAlias = (a: string, b: string) => {
  const x = a.trim().toLowerCase();
  return x !== "" && x === b.trim().toLowerCase();
};

/** Is `earlier` a stay by the same person as `stay`? */
export const samePerson = (
  stay: StayStart,
  earlier: StayStart,
  placeholderId: string,
  guestsById: Map<string, GuestIdentity>,
): boolean => {
  if (stay.guestId === placeholderId) {
    // Two AirBnB stays: the alias is all AirBnB leaves us of a name.
    if (earlier.guestId !== placeholderId || !sameAlias(stay.alias, earlier.alias)) return false;
    const a = last4OfDescription(stay.description);
    const b = last4OfDescription(earlier.description);
    return !(a && b && a !== b);
  }
  if (earlier.guestId === stay.guestId) return true;
  if (earlier.guestId !== placeholderId) return false;
  // A house guest's AirBnB stay from before they booked direct.
  const guest = guestsById.get(stay.guestId);
  if (!guest) return false;
  const phone4 = last4OfPhone(guest.phone);
  const stay4 = last4OfDescription(earlier.description);
  return !!phone4 && stay4 === phone4 && aliasNamesGuest(earlier.alias, guest.name);
};

export const isReturningStay = (
  stay: StayStart,
  past: StayStart[],
  placeholderId: string,
  guestsById: Map<string, GuestIdentity>,
): boolean => {
  if (!stay.guestId) return false;
  let before = false;
  for (const p of past) {
    if (p.start >= stay.start) continue;
    if (!samePerson(stay, p, placeholderId, guestsById)) continue;
    // A stay that runs right up to this one (checkout morning on or after
    // this first night) is the SAME visit: an extension, or a move to another
    // room. That guest already had their welcome; a second bag in the second
    // room is not a return.
    if (shiftKey(p.lastNight || p.start, 1) >= stay.start) return false;
    before = true;
  }
  return before;
};
