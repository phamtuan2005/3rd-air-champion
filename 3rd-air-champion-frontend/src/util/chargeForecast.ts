// Guest charges in the PROJECTED profit.
//
// A charge (a cancellation fee above all) has no stay behind it, so the
// projection — which prices open nights — never saw one coming. Every month
// still ahead projected $0 in charges, while October brought $128 and November
// $496. The host: guests' plans change all the time, charges are part of the
// business, and once they form a pattern the projection has to count them
// (2026-11-29).
//
// Deliberately plain: the average of recent whole months. Charges are lumpy
// (one month $0, the next $496), and anything cleverer than an average would
// be chasing noise in a handful of records.

const LOOKBACK_MONTHS = 6;

const monthIndex = (mk: string) => {
  const [y, m] = mk.split("-").map(Number);
  return y * 12 + (m - 1);
};

export interface ChargePattern {
  perMonth: number; // average charges in a whole month
  months: number; // how many whole months that average is over
}

// The typical month's charges, from the whole months before `currentMonthKey`
// (yyyy-MM). The current month is left out because it is not over: on the 3rd
// it would drag the average down for no reason.
//
// The window never reaches back before the first charge ever recorded. Charges
// only began being kept on 2026-08-24; the months before read $0 because there
// was nowhere to write one, not because nobody cancelled.
export const chargePattern = (
  charges: { date: string; amount: number }[],
  currentMonthKey: string,
): ChargePattern => {
  if (charges.length === 0) return { perMonth: 0, months: 0 };
  const current = monthIndex(currentMonthKey);
  const first = Math.min(...charges.map((c) => monthIndex(c.date.slice(0, 7))));
  const from = Math.max(first, current - LOOKBACK_MONTHS);
  const months = current - from;
  if (months <= 0) return { perMonth: 0, months: 0 };
  let sum = 0;
  for (const c of charges) {
    const i = monthIndex(c.date.slice(0, 7));
    if (i >= from && i < current) sum += c.amount;
  }
  return { perMonth: sum / months, months };
};

// What a month's charges are projected to come to.
//  - A month that is over: what was charged. Nothing is left to expect.
//  - This month: what is charged so far, plus the pattern for the days still
//    to come. On the 29th that is a day's worth, not a whole month's.
//  - A month ahead: the pattern, or what is already recorded if that is more.
//    A fee entered early is part of that month's pattern, not on top of it.
export const projectedMonthCharges = (
  actual: number,
  pattern: ChargePattern,
  monthKey: string,
  todayKey: string, // yyyy-MM-dd
): number => {
  const mk = monthIndex(monthKey);
  const now = monthIndex(todayKey.slice(0, 7));
  if (mk < now) return actual;
  if (mk > now) return Math.max(actual, pattern.perMonth);
  const [y, m, d] = todayKey.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const daysLeft = daysInMonth - d + 1; // today is still to come
  return actual + (pattern.perMonth * daysLeft) / daysInMonth;
};
