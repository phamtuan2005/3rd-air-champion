// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/requestPrice.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { loyaltyFee } from "./loyaltyDiscount";
import { nightPrice } from "./nightPrice";

// What a request nobody has answered will cost the guest: the price booking it
// puts on the calendar, night by night (util/nightPrice). Mon–Thu at the
// room's Mon–Thu rate, the price the host set on a night where it counts, the
// guest's own rate where they have one, loyalty off the nights that are not
// deals. A $0 rate is family's, and stays $0.
//
// One place because it was three: the To Do priced a request this way, while
// TiMag's Requests list and the matching of payments to requests used one rate
// for every night. Cozy on a Thursday read $55 in the list and was booked at
// $64 (host, 2027-01-01). The backend copies this file
// (scripts/sync-cleaning-rule.js).
export const requestPrice = (o: {
  room: { price?: number | null; peakPrice?: number | null };
  /** The first night, yyyy-MM-dd. */
  start: string;
  nights: number;
  /** The price the host set on a night of this room, if any. */
  setOn: (night: string) => number | null | undefined;
  /** The guest's own rate for this room; null or undefined when they have none. */
  ownRate?: number | null;
  loyaltyPerNight?: number;
}): number => {
  // UTC days: a night is its date, whatever the phone's time zone.
  const first = Date.parse(`${o.start.slice(0, 10)}T00:00:00Z`);
  const own = typeof o.ownRate === "number" ? o.ownRate : null;
  const loyalty = Number(o.loyaltyPerNight) || 0;
  let total = 0;
  let deals = 0;
  for (let i = 0; i < o.nights; i++) {
    const night = new Date(first + i * 86_400_000).toISOString().slice(0, 10);
    const p = nightPrice(o.room, night, o.setOn(night), own, loyalty);
    total += p.rate;
    if (p.deal) deals += 1;
  }
  total += loyaltyFee(loyalty, o.nights - deals)?.amount ?? 0;
  return Math.round(total * 100) / 100;
};
