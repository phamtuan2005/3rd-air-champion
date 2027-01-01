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

// ── Busy nights and quiet nights ─────────────────────────────────────────────
//
// AirBnB's price changes night by night, and it cannot be read by itself (see
// above), nor copied night by night out of AirBnB's calendar: its days are not
// text. What AirBnB does let the host copy is a selection of nights, as
// "Price per night $99 - $106". The house's pattern is steady (Anh-Tuan,
// 2026-12-31: "Monday, Tue, Wed, Thurs peak, Friday, Sat, Sun low"): weeknights
// are the engineers' nights. So one pasted range gives two prices: the high end
// for Mon–Thu nights, the low end for Fri–Sun. A single price is every night.
//
// The room's own `price` stays the QUIET rate, so everything that only ever
// read one number ("from $X") still shows the cheapest night; `peakPrice` is
// the busy-night rate, null when every night costs the same.

/** The two AirBnB prices in what the host pasted or typed, or null when there is no price in it. */
export const parseAirbnbPrices = (text: string): { low: number; high: number } | null => {
  const raw = String(text ?? "");
  // A whole AirBnB selection pasted: the figures after "Price per night".
  const at = raw.search(/price per night/i);
  const scope = at >= 0 ? raw.slice(at) : raw;
  const amounts = (scope.match(/\d[\d,]*(?:\.\d+)?/g) ?? [])
    .map((s) => Number(s.replace(/,/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0)
    .slice(0, 2);
  if (amounts.length === 0) return null;
  return { low: Math.min(...amounts), high: Math.max(...amounts) };
};

/** Whether the night of `night` (yyyy-MM-dd) is a busy one: Mon, Tue, Wed or Thu, by UTC day. */
export const isPeakNight = (night: string): boolean => {
  const day = new Date(`${String(night).slice(0, 10)}T00:00:00Z`).getUTCDay();
  return day >= 1 && day <= 4;
};

/** What a room costs a guest with no rate of their own on the night of `night`. */
export const nightlyRate = (room: { price?: number | null; peakPrice?: number | null }, night: string): number => {
  const quiet = Number(room.price) || 0;
  const peak = Number(room.peakPrice);
  return isPeakNight(night) && Number.isFinite(peak) && peak > 0 ? peak : quiet;
};

/** The fee row that carries what a stay's Mon–Thu nights cost above the room's `price`. */
export const PEAK_FEE_LABEL = "Mon–Thu nights";

/**
 * What the Mon–Thu nights among `nights` add to a stay booked at the room's
 * `price` on every night, as the one per-stay fee that says so; null when they
 * add nothing. A booking is stamped at one price a night, so the difference
 * rides beside it, counted once like every fee.
 */
export const peakFee = (
  room: { price?: number | null; peakPrice?: number | null },
  nights: string[],
): { label: string; amount: number } | null => {
  const quiet = Number(room.price) || 0;
  const cents = nights.reduce((s, n) => s + Math.round((nightlyRate(room, n) - quiet) * 100), 0);
  return cents > 0 ? { label: PEAK_FEE_LABEL, amount: cents / 100 } : null;
};

/** The room's two TiBook rates, quiet first; one when every night costs the same. */
export const roomRates = (room: { price?: number | null; peakPrice?: number | null }): number[] => {
  const quiet = Number(room.price) || 0;
  const peak = Number(room.peakPrice);
  return Number.isFinite(peak) && peak > 0 && peak !== quiet ? [quiet, peak] : [quiet];
};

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
