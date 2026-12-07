import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";

// The rules behind TiBook's "Change or cancel" on a stay. Pure, so the cases a
// guest could be misled by are pinned in stayChange.test.ts.

export type RefundTier = "full" | "half" | "none";

/**
 * What cancelling TODAY would mean under the host's policy, for this stay.
 * The policy alone is a table the guest has to do sums against; the sheet
 * does the sum for them (CLAUDE.md: never leave a person work the app could
 * do). Matches formatCancellationPolicy's tiers exactly: full from
 * `fullDays` before, half from `halfDays` up to the day before that, none
 * inside `halfDays`.
 */
export const refundTier = (
  checkIn: string,
  today: string,
  fullDays: number,
  halfDays: number
): { tier: RefundTier; daysBefore: number } => {
  const daysBefore = differenceInCalendarDays(parseISO(checkIn), parseISO(today));
  const tier: RefundTier = daysBefore >= fullDays ? "full" : daysBefore >= halfDays ? "half" : "none";
  return { tier, daysBefore };
};

/**
 * The refund in dollars, worked out rather than left to the guest (host,
 * 2026-12-07: "the refund should be calculated explicitly"). Cents, so a 50%
 * of an odd total is not shown as a long decimal.
 */
export const refundAmount = (total: number, tier: RefundTier): number =>
  Math.round(total * (tier === "full" ? 1 : tier === "half" ? 0.5 : 0) * 100) / 100;

export const refundPercent = (tier: RefundTier): number => (tier === "full" ? 100 : tier === "half" ? 50 : 0);

/** Every night of a stay, yyyy-MM-dd. */
export const nightsOf = (firstNight: string, nights: number): string[] =>
  Array.from({ length: Math.max(0, nights) }, (_, i) => format(addDays(parseISO(firstNight), i), "yyyy-MM-dd"));

/**
 * The new nights the guest's room is NOT free on. Nights of the stay being
 * moved count as free: the calendar has them booked under this very guest, and
 * moving a stay by one night would otherwise report its own nights as taken
 * (TIBOOK.md rule 4 — a night the guest already has is not "unavailable").
 */
export const takenNights = (
  newDate: string,
  newNights: number,
  oldDate: string,
  oldNights: number,
  isFree: (night: string) => boolean
): string[] => {
  const own = new Set(nightsOf(oldDate, oldNights));
  return nightsOf(newDate, newNights).filter((n) => !own.has(n) && !isFree(n));
};

// The longest new stay the form sends, the same cap as the backend
// (util/stayChange.ts there). A longer one is a conversation with the host.
export const NEW_NIGHTS_MAX = 45;
