// What TiBook's credit ribbon shows a guest (GuestCreditRibbon).
//
// The backend's /guest-by-phone already answers with `creditLeft`: the total of
// the guest's credits NOT yet used (backend util/guestCredit). The host wanted
// it in front of the guest on every screen, not only inside My Bookings and the
// booking form, so a guest who was owed $25 knew it before they started
// counting what a stay would cost (host, 2026-12-11).
//
// Kept apart from the component so the rule is tested: on money, silent beats
// wrong. Anything that is not a positive number — a missing field from an older
// backend, a string, a credit already used up — shows nothing at all, never
// "$0" or "$NaN".

// The amount to show, rounded to the cent, or 0 to show no ribbon.
export const creditToShow = (credit: unknown): number => {
  const n = typeof credit === "number" ? credit : Number(credit);
  if (!Number.isFinite(n)) return 0;
  const cents = Math.round(n * 100) / 100;
  return cents > 0 ? cents : 0;
};

// "25" or "12.50" — the number that goes in the "${amount}" slot of the
// translated lines, which carry their own "$". Whole dollars without ".00",
// as the loyalty banner and the holds popup already print them.
export const creditAmountText = (amount: number): string =>
  Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
