// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/nightPrice.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { nightlyRate } from "./airbnbPrice";
import { usualNightly } from "./loyaltyDiscount";

// What one night in one room costs one guest, with the price the host set on
// that room-night taken in.
//
// Why (Anh-Tuan, 2026-12-31): "in the TiMag, when click on a day, if the room is
// still available, we should be able to set the price for it" — any price, higher
// or lower, on any night. It grew out of the last-minute deal (2026-12-11), a
// LOWER price on tonight or the next two nights, and is kept in the same record
// (backend model/lastMinuteDealSchema), so the deals already set keep working.
//
// The rule, one place for the booking, the estimate, TT, the calendars and the
// connector (the backend copies this file, scripts/sync-cleaning-rule.js):
//
//  - No rate of their own: the set price REPLACES the room's rate that night,
//    higher or lower. Lower than what they would pay is a deal: that price
//    exactly, with no loyalty discount on top (a discount on a discount). The
//    same or higher is the night's price, loyalty still off it.
//  - A rate of their own (a price the host agreed with them): the set price
//    counts only when it is lower than what they normally pay. A busy-night
//    price the host raises for strangers never raises a price he agreed.
//  - $0 is family's, and stays $0.

export interface NightPrice {
  /** What the guest pays for the night. */
  price: number;
  /** Before any loyalty discount: the deal itself on a deal night. */
  rate: number;
  /** A set price below what they would pay otherwise: shown as a deal, no loyalty that night. */
  deal: boolean;
  /** A set price above the room's own rate, for a guest without their own rate. */
  raised: boolean;
}

export const nightPrice = (
  room: { price?: number | null; peakPrice?: number | null },
  night: string, // yyyy-MM-dd
  setPrice?: number | null,
  ownRate?: number | null,
  loyaltyPerNight?: number,
): NightPrice => {
  const hasOwn = typeof ownRate === "number" && Number.isFinite(ownRate);
  const base = hasOwn ? (ownRate as number) : nightlyRate(room, night);
  const usual = usualNightly(base, loyaltyPerNight);
  const set = typeof setPrice === "number" && Number.isFinite(setPrice) && setPrice > 0 ? setPrice : null;
  if (set == null) return { price: usual, rate: base, deal: false, raised: false };
  if (set < usual) return { price: set, rate: set, deal: true, raised: false };
  // Not lower than what they pay anyway. A price agreed with them stays.
  if (hasOwn || set <= base) return { price: usual, rate: base, deal: false, raised: false };
  return { price: usualNightly(set, loyaltyPerNight), rate: set, deal: false, raised: true };
};
