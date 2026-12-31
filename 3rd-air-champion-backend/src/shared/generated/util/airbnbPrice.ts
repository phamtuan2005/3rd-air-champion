// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/airbnbPrice.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

// A room's TiBook price, from the price AirBnB shows for it.
//
// Why (Anh-Tuan, 2026-12-31): "Becsause AirBnB charge me 15% for hsoting fee".
// A guest who pays AirBnB $88 leaves the host $75. TiBook takes no fee, so it
// asks the guest $75: the host nets the same and the guest keeps the 15%.
//
// Typed by the host, about once a day, in TiMag's Rates. Reading AirBnB's price
// by itself was looked at and turned down (2026-12-31): the listing page does
// not carry it, only AirBnB's private API behind the page does, which is against
// AirBnB's terms and breaks or gets the server blocked when AirBnB changes it.
//
// The server writes the result into the room's own rate (graphql/resolvers/
// room.ts), so TiBook, TT, the booking and the connector all go on reading the
// one number they always read. No imports: the backend copies this file
// (scripts/sync-cleaning-rule.js).

/** What AirBnB keeps of what the guest pays. */
export const AIRBNB_HOST_FEE = 0.15;

/** Higher than any of the house's rooms will ever be; a typo with a zero too many stops here. */
export const MAX_AIRBNB_PRICE = 2000;

/** Why an AirBnB price cannot be saved, or "" when it can. */
export const airbnbPriceProblem = (price: unknown): string => {
  if (typeof price !== "number" || !Number.isFinite(price)) return "Type the price AirBnB shows, like 88.";
  // $0 is a family rate, and that belongs to a guest, never to a room.
  if (price <= 0) return "The AirBnB price must be more than $0.";
  if (price > MAX_AIRBNB_PRICE) return `That is more than $${MAX_AIRBNB_PRICE} a night. Check the number.`;
  return "";
};

/** The TiBook price for an AirBnB price, to the whole dollar: $88 → $75. */
export const tibookPriceFrom = (airbnbPrice: number): number => Math.round(airbnbPrice * (1 - AIRBNB_HOST_FEE));

/**
 * How long ago the AirBnB price was typed, in the house's own days (Pacific),
 * so a price typed at 11pm reads "yesterday" the next morning. `today` and
 * `then` are yyyy-MM-dd keys.
 */
export const daysAgoWords = (then: string, today: string): string => {
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${then}T00:00:00Z`)) / 86_400_000);
  if (!Number.isFinite(days)) return "";
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
};
