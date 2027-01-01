// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/loyaltyDiscount.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { feeType } from "./types/bookingType";

// The discount a long-staying guest has earned, as money off the stay.
//
// The house gives it per NIGHT — "five dollars a night off" is how it is
// agreed with a nurse who has been here two years — but a booking records it
// as ONE per-stay fee with a negative amount, because that is the mechanism
// that already exists end to end: stored on every night, counted once, shown
// itemised in the guest's confirmation text, and carried into the month's
// money without a second code path.
//
// So the number typed is per night, and the number stored is the whole stay.
// Keeping that conversion in one tested place is the point of this file: the
// booking modal, the confirmation text and the stored fee must never disagree
// about what a $5 discount on six nights comes to.
export const LOYALTY_FEE_LABEL = "Loyalty discount";

// The loyalty discount sits apart from every other fee in the confirmation
// text: parking and cleaning are itemised with the rooms and are part of what
// the stay costs, while the discount is subtracted from that cost afterwards.
// The house asked for it to read as arithmetic —
//
//   Total price = $600
//   Loyalty discount = -$30
//   To pay = $570
//
// so the composer needs the two kinds of fee apart. Splitting by label is
// enough because the label is written in exactly one place (LOYALTY_FEE_LABEL).
export const splitLoyalty = (
  fees: feeType[],
): { loyaltySum: number; otherFees: feeType[] } => {
  let loyaltyCents = 0;
  const otherFees: feeType[] = [];
  for (const fee of fees) {
    const amount = Number(fee.amount) || 0;
    if (fee.label === LOYALTY_FEE_LABEL) loyaltyCents += Math.round(amount * 100);
    else otherFees.push(fee);
  }
  return { loyaltySum: loyaltyCents / 100, otherFees };
};

// How the host TYPES an adjustment, before it becomes money: amounts stay
// strings so a half-finished "1." is still editable.
export type adjustmentDraft = { label: string; amount: string };

// Fees and discounts are edited as two lists and stored as one.
//
// The host asked for this outright, and named the reason: the house has a
// second manager, and "she would get confused adding a discount in the fee
// categories". So the discount box takes the plain positive number anyone
// would say out loud - five dollars off - and the SIGN is this code's job.
//
// Math.abs and not a negation, deliberately: a manager who types "-5" into a
// box already labelled with a minus means five dollars OFF. Negating that
// would quietly add five dollars to what the guest owes, and nothing on
// screen would look wrong.
export const mergeAdjustments = (
  fees: adjustmentDraft[],
  discounts: adjustmentDraft[],
): feeType[] => [
  ...fees
    .map((f) => ({ label: f.label.trim(), amount: Number(f.amount) || 0 }))
    .filter((f) => f.label !== "" || f.amount !== 0),
  ...discounts
    .map((d) => ({
      label: d.label.trim() || "Discount",
      amount: -Math.abs(Number(d.amount) || 0),
    }))
    .filter((d) => d.amount !== 0),
];

// The inverse, for opening the editor: split the stored list by SIGN and show
// every discount as the positive figure it was typed as.
export const splitAdjustments = (
  fees: feeType[] | undefined,
): { fees: adjustmentDraft[]; discounts: adjustmentDraft[] } => ({
  fees: (fees ?? [])
    .filter((f) => (Number(f.amount) || 0) >= 0)
    .map((f) => ({ label: f.label, amount: String(f.amount) })),
  discounts: (fees ?? [])
    .filter((f) => (Number(f.amount) || 0) < 0)
    .map((f) => ({ label: f.label, amount: String(Math.abs(Number(f.amount) || 0)) })),
});

export const loyaltyFee = (perNight: number, nights: number): feeType | null => {
  // A blank input, a zero, or a negative typed by accident all mean "no
  // discount" rather than "a charge". Nothing here may ever ADD money.
  const rate = Number(perNight);
  if (!Number.isFinite(rate) || rate <= 0) return null;
  if (!Number.isFinite(nights) || nights <= 0) return null;

  // Cents, not floats: 4.35 * 3 is 13.049999999999999 in binary floating point,
  // and a stay's discount is money somebody reconciles by hand.
  const cents = Math.round(rate * 100) * nights;
  if (cents <= 0) return null;

  return { label: LOYALTY_FEE_LABEL, amount: -(cents / 100) };
};

// What a guest with a loyalty discount actually pays a night, for TiBook to
// print beside their agreed rate struck through. The discount was only ever
// told to her inside My Bookings, so the room cards quoted the undiscounted
// figure as "your rate" — the right number, minus the thing she was promised.
//
// null means "nothing to strike": no agreed rate to show, no discount, or a
// family guest on a deliberate $0, who is told "no charge" and must never see
// a struck-through $0 next to a $0. Never below zero — a discount cannot turn
// into the house paying the guest.
export const discountedNightly = (
  rate: number | undefined,
  perNight: number | undefined,
): number | null => {
  if (rate == null || !Number.isFinite(rate) || rate <= 0) return null;
  const off = Number(perNight);
  if (!Number.isFinite(off) || off <= 0) return null;
  // Cents, as loyaltyFee does, so $72.50 less $5 is not $67.49999.
  return Math.max(0, Math.round(rate * 100) - Math.round(off * 100)) / 100;
};

// What a guest normally pays a night: their rate, less any loyalty discount.
//
// This is the figure a last-minute deal has to beat, and the only one. The
// server weighed deals against the rate BEFORE loyalty while TiBook weighed
// them after it, so a $57 deal hidden from a guest on $60 less $5 still charged
// her $57 instead of $55 (AnhTuan, 2026-12-29). Both sides ask here now.
export const usualNightly = (rate: number, perNight: number | undefined): number =>
  discountedNightly(rate, perNight) ?? rate;

// The fees a stay keeps when it is MODIFIED.
//
// Modify Booking does not edit a stay in place: it unbooks every night and
// books the new span afresh, and a fresh booking has no fees. That is how a
// nurse's loyalty discount vanished the moment her held (R) stay was switched
// to confirmed — the discount was on the old rows, the old rows were deleted,
// and the new ones were written by the same call a brand-new booking uses.
//
// Parking, cleaning and the like are per stay and come across unchanged. The
// loyalty row is the one that depends on the span: it is dollars per NIGHT
// agreed with the guest and stored as a whole-stay amount, so when the nights
// change it is rebuilt from the per-night figure the old row implies.
export const carryFeesToNewSpan = (
  fees: feeType[] | undefined,
  oldNights: number,
  newNights: number,
): feeType[] => {
  const { loyaltySum, otherFees } = splitLoyalty(fees ?? []);
  if (loyaltySum === 0) return otherFees;
  // loyaltySum is negative (it is money off). Cents, as loyaltyFee does, so
  // the rebuilt row is exactly what the booking modal would have written.
  const perNightCents =
    oldNights > 0 ? Math.round((-loyaltySum * 100) / oldNights) : 0;
  const rebuilt = loyaltyFee(perNightCents / 100, newNights);
  return rebuilt ? [...otherFees, rebuilt] : otherFees;
};

// The loyalty discount per night behind a stay's whole-stay row, for a stay
// whose nights CHANGE: the server prices the new nights with it (resolver
// updateBookingFees).
//
// The row does not say how many nights it was for: a night sold as a deal takes
// no discount (util/nightPrice), so $10 on a three-night stay can be $5 on two.
// The rate agreed with the guest is taken when the row is a whole number of
// nights at it; otherwise the row is spread over the stay, as above.
export const loyaltyPerNightOn = (
  fees: feeType[] | undefined,
  nights: number,
  agreed: number | undefined,
): number => {
  const cents = Math.round(-splitLoyalty(fees ?? []).loyaltySum * 100);
  if (cents <= 0 || nights <= 0) return 0;
  const rate = Math.round((Number(agreed) || 0) * 100);
  if (rate > 0 && cents % rate === 0 && cents / rate <= nights) return rate / 100;
  return Math.round(cents / nights) / 100;
};
