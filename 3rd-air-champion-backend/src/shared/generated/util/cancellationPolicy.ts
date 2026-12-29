// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/cancellationPolicy.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

// A translator for the policy's sentences. TiBook passes its own t() so a
// German guest reads it in German; TiMag passes nothing and gets the English it
// always had. Not wired to TiBook's language directly, because TiMag quotes the
// same policy in the messages the host sends, and those stay English whatever
// language TiBook was last left in on that device.
type Translate = (en: string, vars?: Record<string, string | number>) => string;
const asIs: Translate = (s, vars) =>
  vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;

// The one line worth showing before the fine print. A cancellation policy read
// at booking time is reassurance, not a warning — so the generous half leads and
// the refund tiers wait behind a tap.
export const cancellationHeadline = (fullRefundDays: number, tr: Translate = asIs): string =>
  tr("Free cancellation up to {days} days before check-in", { days: fullRefundDays });

/** The tiers alone, for the public pages, which say the terms and nothing softer. */
export const cancellationTiers = (fullRefundDays: number, halfRefundDays: number, tr: Translate = asIs): string =>
  tr("Full refund if you cancel {full}+ days before check-in", { full: fullRefundDays }) + " · " +
  tr("50% refund if {half}–{last} days before", { half: halfRefundDays, last: fullRefundDays - 1 }) + " · " +
  tr("No refund within {half} days.", { half: halfRefundDays });

export const formatCancellationPolicy = (fullRefundDays: number, halfRefundDays: number, tr: Translate = asIs): string =>
  tr("We fully understand your plans can change, and TT House will be flexible with that.") + " " +
  cancellationTiers(fullRefundDays, halfRefundDays, tr) + " " +
  tr("Feel free to reach out to us anytime!");

// ── The deadline, as a date ──────────────────────────────────────────────────
//
// "Free cancellation up to 7 days before check-in" leaves the sum to the guest,
// and to a guest's AI assistant, which is worse at it: counting back across a
// month end, in the house's time zone, from a check-in it may have read off by
// a night. Anh-Tuan asked for a clear cancellation deadline (2026-12-17) so an
// assistant comparing TT House with an Airbnb listing has a date to compare,
// the way Airbnb gives one. So the date is worked out here, once, and TiBook,
// the room pages, the public API and the connector all print it.
//
// The same tiers as refundTier (util/stayChange.ts), counted in calendar days:
// a full refund while the check-in is `fullDays` or more days away, half while
// it is `halfDays` or more, none after. So the last day for a full refund is
// the check-in day minus `fullDays`, all of that day. Days are the HOUSE's
// days (Pacific), which is why every sentence below says so: a guest in Berlin
// reading "until Jan 3" otherwise assumes their own midnight, nine hours early.
//
// Each sentence names the minute and what cancelling costs after it, not only
// the day (Anh-Tuan, 2026-12-29: "exact deadline date/time Pacific + charge
// after"). It used to say "until the end of Jan 3" and "50% refund": true, but
// a guest comparing it with another listing had to work out both the hour and
// what they would owe. 11:59 PM is the same moment the API gives as
// full_refund_until_time (backend util/stayTerms).
//
// Plain string arithmetic on yyyy-MM-dd keys, by UTC day, with no date
// library: this file is copied into the backend (scripts/sync-cleaning-rule.js)
// and the two projects carry different date-fns versions. A key run through a
// local time zone shifts a day for anyone east or west of the host (CLAUDE.md).

const DAY_MS = 86_400_000;

/** A yyyy-MM-dd key moved by `days` (negative goes back). */
export const shiftDayKey = (key: string, days: number): string =>
  new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

export interface CancellationDeadlines {
  /** The last day, at the house, a cancellation gets a full refund. */
  fullRefundUntil: string;
  /** The last day for 50% back, or null when the policy has no half tier. */
  halfRefundUntil: string | null;
  /** What cancelling on `today` would get. */
  today: RefundTierToday;
}

export type RefundTierToday = "full" | "half" | "none";

/**
 * The dates the refund changes for a stay that begins on `checkIn`, and where
 * `today` (the house's today, yyyy-MM-dd) falls among them.
 */
export const cancellationDeadlines = (
  checkIn: string,
  today: string,
  fullDays: number,
  halfDays: number,
): CancellationDeadlines => {
  const fullRefundUntil = shiftDayKey(checkIn, -fullDays);
  // A half tier that starts no later than the full one is no tier at all:
  // "50% refund if 7–6 days before" with half = full = 7 reads as a typo.
  const halfRefundUntil = halfDays < fullDays ? shiftDayKey(checkIn, -halfDays) : null;
  const tier: RefundTierToday =
    today <= fullRefundUntil ? "full" : halfRefundUntil && today <= halfRefundUntil ? "half" : "none";
  return { fullRefundUntil, halfRefundUntil, today: tier };
};

/**
 * The deadline in sentences, for the guest or their assistant. `date` writes a
 * yyyy-MM-dd key the way the reader reads dates (TiBook passes fmtDate).
 * Only the tiers still ahead are said: a guest a day before check-in has no
 * use for the date free cancellation ended.
 */
export const cancellationDeadlineLines = (
  d: CancellationDeadlines,
  halfDays: number,
  date: (key: string) => string,
  tr: Translate = asIs,
): string[] => {
  if (d.today === "full")
    return [
      tr("Free cancellation until 11:59 PM Pacific time on {date}.", { date: date(d.fullRefundUntil) }),
      d.halfRefundUntil
        ? tr("After that, cancelling by 11:59 PM on {date} costs 50% of the stay, and later the full price.", { date: date(d.halfRefundUntil) })
        : tr("After that, cancelling costs the full price of the stay."),
    ];
  if (d.today === "half" && d.halfRefundUntil)
    return [tr("Cancelling by 11:59 PM Pacific time on {date} costs 50% of the stay, and later the full price.", { date: date(d.halfRefundUntil) })];
  return [tr("This stay starts in under {half} days, so cancelling it now would not be refunded.", { half: halfDays })];
};
