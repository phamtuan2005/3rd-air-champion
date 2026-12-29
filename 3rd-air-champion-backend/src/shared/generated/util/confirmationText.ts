// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/confirmationText.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { addDays, format } from "date-fns";
import { feeType } from "./types/bookingType";
import { formatCancellationPolicy } from "./cancellationPolicy";
import { splitLoyalty } from "./loyaltyDiscount";
import { guestSignoff } from "./cleanerMessage";
import { PayWays, payLines } from "./payWays";

// The booking confirmation a guest is texted, as plain functions.
//
// It lived inside TiMag's useMessaging hook, which only a browser can run.
// Since 2026-12-17 the server books requests by itself and the host's phone
// texts the confirmation (host: "auto accept and book the guests in. Then auto
// send them the confirmation via phone"), so the server needs the same words.
// It is copied to the backend by scripts/sync-cleaning-rule.js rather than
// retyped: a second copy of a price text is a second place for a total to be
// wrong. useMessaging now calls these.

// A single booking row the confirmation text bills for.
export interface ConfirmationBooking {
  startDate: string; // ISO or yyyy-MM-dd
  duration: number;
  roomName: string;
  pricePerNight: number;
  fees?: feeType[]; // per-stay extra charges, itemized + added to the total
}

export type ConfirmationLineItem = ConfirmationBooking & { paidNights: number };

export interface ConfirmationTerms {
  cancellationFullRefundDays?: number;
  cancellationHalfRefundDays?: number;
  /** How to pay, said under "To pay" while something is owed. */
  pay?: PayWays & { url: string };
  /** Decides when a date needs its year. Tests pin it. */
  now?: Date;
}

// The calendar day a stored date names. Dates are yyyy-MM-dd keyed by UTC day
// (CLAUDE.md), so the day is read off the string itself: the browser used to
// do this through its own time zone, which agreed only because the host's
// browser sits in the house's zone, and the server's need not.
const dayOf = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const formatListWithAnd = (items: string[]): string => {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
};

// "Your bookings for December and January are now as follows:". `fallback` is
// the month named when there is no stay to take months from.
export const monthHeader = (months: Date[], lead = "Your bookings", fallback: Date = new Date(), now: Date = new Date()): string => {
  const currentYear = now.getFullYear();
  const name = (m: Date) => format(m, m.getFullYear() !== currentYear ? "LLLL yyyy" : "LLLL");
  return `${lead} for ${months.length > 0 ? formatListWithAnd(months.map(name)) : name(fallback)} are now as follows:\n`;
};

/** The months the stays start in, each once, in order. */
export const monthsOf = (startDates: string[]): Date[] => {
  const keys = [...new Set(startDates.map((s) => s.slice(0, 7)))].sort();
  return keys.map((k) => dayOf(`${k}-01`));
};

// The single source of truth for the confirmation format. The month-view
// "Confirm Booking" button, the Book Rooms modal and the server's automatic
// booking all feed it line items, so the wording, pricing, totals and "To pay"
// math are always identical; only the set of bookings differs.
export const composeConfirmationText = (
  guestName: string,
  header: string,
  lineItems: ConfirmationLineItem[],
  totalPaidAmount: number,
  // Guest credit marked used on THIS booking. It belongs to the guest, never
  // to a stay, so it is not a fee: it comes off what is owed, on a line of its
  // own, as the loyalty discount does. A guest with $20 credit asked to book
  // and was told the full price (host, 2026-12-16).
  creditUsed = 0,
  terms: ConfirmationTerms = {},
): string => {
  const currentYear = (terms.now ?? new Date()).getFullYear();

  let totalPrice = 0;
  let numberOfNights = 0;

  const bookingDetails = lineItems
    .map((item) => {
      const startDate = dayOf(item.startDate);
      const weekday = format(startDate, "EEE");
      const dateFormatted = format(startDate, startDate.getFullYear() !== currentYear ? "MMM d, yyyy" : "MMM d");
      const duration = item.duration;
      const endDate = addDays(startDate, duration);
      const endWeekday = format(endDate, "EEE");
      const endDateFormatted = format(endDate, endDate.getFullYear() !== currentYear ? "MMM d, yyyy" : "MMM d");

      const roomName = item.roomName;
      const pricePerNight = item.pricePerNight;

      numberOfNights += duration;

      const bookingPaidAmount = item.paidNights * pricePerNight;
      const paidLabel = item.paidNights === 0 ? "" : `(paid $${bookingPaidAmount})`;

      if (duration === 1) {
        totalPrice += pricePerNight;
        return `* ${weekday} to ${endWeekday} morning, ${dateFormatted} - ${endDateFormatted} morning, 1 night, ${roomName}, $${pricePerNight} ${paidLabel}`.trimEnd();
      } else {
        const lineTotal = pricePerNight * duration;
        totalPrice += lineTotal;
        return `* ${weekday} to ${endWeekday} morning, ${dateFormatted} - ${endDateFormatted} morning, ${duration} nights, ${roomName}, $${pricePerNight} * ${duration} = $${lineTotal} ${paidLabel}`.trimEnd();
      }
    })
    .join("\n");

  // Per-stay extra fees, itemized after the room lines and rolled into the
  // total — EXCEPT the loyalty discount, which the house wants shown under
  // "Total price" instead, as money coming off a cost already stated.
  const allFees = lineItems.flatMap((li) => li.fees ?? []);
  const { loyaltySum, otherFees } = splitLoyalty(allFees);
  const feesSum = otherFees.reduce((s, f) => s + (Number(f.amount) || 0), 0);
  const feeLines = otherFees
    .map((f) => `* ${f.label || "Fee"}: ${f.amount < 0 ? "-" : ""}$${Math.abs(f.amount)}`)
    .join("\n");

  const details = lineItems.length > 0 ? bookingDetails + (feeLines ? `\n${feeLines}` : "") + "\n" : "";
  // "Total price" is the stay BEFORE the loyalty discount, so the lines read
  // as arithmetic a guest can follow down the message.
  const grandTotal = totalPrice + feesSum;
  // loyaltySum is negative or zero; it never adds to what is owed.
  const unpaid = grandTotal + loyaltySum - creditUsed - totalPaidAmount;
  const loyaltyLine = loyaltySum < 0 ? `\nLoyalty discount = -$${Math.abs(loyaltySum)}` : "";
  const creditLine = creditUsed > 0 ? `\nYour credit = -$${creditUsed}` : "";
  const politePreface = `Many thanks for your ${numberOfNights === 1 ? "inquiry" : "inquiries"}!`;
  const accomodationPreface = numberOfNights > 3 ? "I do my best to accomodate you." : "";
  // Cancellation policy sent with every confirmation so terms are clear up front.
  const cancellationPolicy =
    terms.cancellationFullRefundDays !== undefined && terms.cancellationHalfRefundDays !== undefined
      ? `\n\n${formatCancellationPolicy(terms.cancellationFullRefundDays, terms.cancellationHalfRefundDays)}`
      : "";

  // How to pay, up front, so nobody has to ask (host, 2026-12-29). Only while
  // something is owed: a paid guest is not asked for money, nor is family on $0.
  const howToPay = unpaid > 0 && terms.pay ? payLines(terms.pay, terms.pay.url) : "";

  return `${guestName === "" ? "" : `Hi ${guestName},`}\n${politePreface}${accomodationPreface ? `\n${accomodationPreface}` : ""}\n${header}${details}\nTotal price = $${grandTotal}${loyaltyLine}${creditLine}${totalPaidAmount > 0 ? `\nTotal paid = $${totalPaidAmount}` : ""}${
    unpaid > 0
      ? `\nTo pay = ${
          totalPaidAmount > 0 && loyaltySum === 0 && creditUsed === 0
            ? `$${grandTotal} - $${totalPaidAmount} = $${unpaid}`
            : `$${unpaid}`
        }`
      : ""
  }${howToPay ? `\n\n${howToPay}` : ""}${cancellationPolicy}\n\nCould you please confirm whether everything is in order?`;
};

// The whole text for a set of just-booked stays, signed. Nothing is paid yet
// unless totalPaidAmount says so, so the rest lands in "To pay".
export const confirmationForBookings = (
  guestName: string,
  bookings: ConfirmationBooking[],
  opts: ConfirmationTerms & {
    totalPaidAmount?: number;
    creditUsed?: number;
    /** "Your additional bookings" from TiMag; a first-time guest has none before. */
    lead?: string;
    /** Who signs: the host, or the logged-in cohost. */
    sender?: string;
  } = {},
): string => {
  const sorted = [...bookings].sort((a, b) => a.startDate.slice(0, 10).localeCompare(b.startDate.slice(0, 10)));
  const months = monthsOf(sorted.map((b) => b.startDate));
  const lineItems: ConfirmationLineItem[] = sorted.map((b) => ({ ...b, paidNights: 0 }));
  const body = composeConfirmationText(
    guestName,
    monthHeader(months, opts.lead ?? "Your additional bookings", opts.now, opts.now),
    lineItems,
    opts.totalPaidAmount ?? 0,
    opts.creditUsed ?? 0,
    opts,
  );
  return `${body}\n\n${guestSignoff(opts.sender)}`;
};
