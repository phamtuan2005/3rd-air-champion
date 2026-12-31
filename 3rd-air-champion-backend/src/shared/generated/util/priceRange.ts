// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/priceRange.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { roomRates } from "./airbnbPrice";

// What a guest with no agreed rate is told a room costs: the room's own rate.
//
// History. Until 2026-11 TiBook showed such a guest no price at all, which left
// a new guest unable to tell a $50 room from a $150 one without messaging the
// host. From 2026-11-10 it showed a range instead, the room's rate up to $10
// more ("Cozy $55–$65/night · flexible"), because the exact figure was still
// agreed with the host. Since 2026-12-31 it shows the one rate (Anh-Tuan:
// "since the Tis system these days are instant booking tool, we no longer need
// to set a price range for each room"): a request for a free room is booked at
// once, at the room's rate (backend util/autoBookRequest), so a range promised
// a conversation that no longer happens, and its top end was a price nobody
// was ever charged.
//
// One rule, used by the room cards, Hero, the gallery, TT and the public pages,
// so no two screens can show a stranger different prices for the same room. A
// rate the guest already HAS always wins over this; this is only for when there
// is none. A PriceRange is still what several rooms span together ("$55–$85":
// cheapest room to dearest); for one room both ends are its rate, and the text
// prints it once.

export interface PriceRange {
  min: number;
  max: number;
}

// A room with no rate set (0, missing, nonsense) gets no price rather than a
// "$0" that reads as a broken price: the screens fall back to saying the price
// is agreed with the host.
//
// Given the room itself, a room priced from a pasted AirBnB range reads its
// Fri–Sun rate to its Mon–Thu one, "$84–$90" (util/airbnbPrice, 2026-12-31).
export const priceRangeOf = (
  room: number | { price?: number | null; peakPrice?: number | null } | null | undefined,
): PriceRange | null => {
  const rate = Number(typeof room === "object" && room ? room.price : room);
  if (!Number.isFinite(rate) || rate <= 0) return null;
  const rates = typeof room === "object" && room ? roomRates(room) : [rate];
  return { min: Math.min(...rates), max: Math.max(...rates) };
};

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

// "$55", or "$55–$85" across rooms. The dollar sign and digits read the same
// in every language TiBook speaks, so the figure itself is not translated; the
// words around it are.
export const priceRangeText = (r: PriceRange): string =>
  r.min === r.max ? money(r.min) : `${money(r.min)}–${money(r.max)}`;
