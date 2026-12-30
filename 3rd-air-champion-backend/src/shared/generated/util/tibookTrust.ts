// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/tibookTrust.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

// Why a guest who has never heard of TT House can trust it: the few facts said
// in the same words on /book, every room page, every guide page, llms.txt and
// the connector.
//
// Why (Anh-Tuan, 2026-12-29): a guest, or a guest's assistant, that finds
// TiBook cold meets a house it does not know asking for a phone number and a
// payment. The listing it knows, on Airbnb, says "Superhost" and "500 reviews"
// before anything else; TiBook said them only in a banner that closes by
// itself, and the city permit nowhere.
//
// Every line is the host's own statement, word for word. They are in ONE place
// so that no two pages can come to say different numbers, and they are fixed
// text rather than read from the database because they are his to state. When
// one changes, change it here: the review count when he wants a new one said,
// the permit when the city renews it (it is stated with its end date), the
// review when there is a newer one to show. The translations are keyed by
// these exact sentences (i18n/*/pages.ts).
//
// No React and no TiBook language context in here: the backend copies this file
// (scripts/sync-cleaning-rule.js).
//
// "Book", never "request" (Anh-Tuan, 2026-12-29: "It is a tool used to book").
// A free room is booked the moment the guest sends (util/autoBookRequest), so
// TiBook's buttons and lines say book; "request" is left only where the host
// still decides: a change or cancellation of a stay, and wish-list dates.

export const TRUST_LINES = [
  "500 guest reviews · Superhost · Host lives in the house",
  "Permitted by the City of Milpitas for short-term rental, permit renewed through Dec 31, 2027",
  "Direct booking confirmed in about 4 minutes — book, pay, get the confirmation text. No platform fee.",
] as const;

// A real guest's words, so they are never translated or tidied; only the line
// saying who wrote them and when is. The name has its space as Anh-Tuan gave it
// (2026-12-29); it first went live run together.
export const TRUST_REVIEW = {
  quote: "Best place to stay in the Bay Area! Highly recommend!",
  by: "Pratiksha Milind, Dec 28, 2026, 5 stars",
} as const;

/** What the block is, for a screen reader; not shown. */
export const TRUST_LABEL = "Why guests trust TT House";

/** The same in one line, for the connector's own descriptions. */
export const TRUST_IN_ONE_LINE = "500 reviews, Milpitas STR permit through 2027, direct booking confirmed in about 4 minutes.";
