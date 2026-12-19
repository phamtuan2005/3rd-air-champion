// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/types/bookingType.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { guestType } from "./guestType";
import { roomType } from "./roomType";

// Per-stay extra charge on a direct booking (parking, cleaning, cancellation,
// …). amount may be negative for a discount.
export interface feeType {
  label: string;
  amount: number;
}

export interface bookingType {
  id: string;
  alias: string;
  price: number;
  airbnbPrice: number;
  fees?: feeType[];
  notes: string;
  earlyCheckin: boolean;
  // When the early guest arrives, "HH:mm" (util/earlyCheckin); "" if unsaid.
  earlyCheckinAt?: string;
  lateCheckout: boolean;
  // A sofa bed to make up. Per booking, not per guest — the same guest may
  // want it one stay and not the next. It exists mainly so the CLEANER knows
  // there is a bed to make that the room does not normally have.
  sofaBed?: boolean;
  // How the room must be made ready for THIS stay, in the host's words
  // ("comforter cover free of detergent odor"). Per booking like sofaBed — the
  // guest-wide `notes` cannot say "this stay". Shown to the cleaner in TiWork.
  specialRequest?: string;
  guest: guestType;
  room: roomType;
  description: string;
  duration: number;
  numberOfGuests: number;
  startDate: string;
  endDate: string;
  airbnbBlocked: boolean;
  reserved?: boolean;
  // yyyy-MM-dd the guest said they would send payment for a HELD stay. "" until
  // asked. Per stay, stored on every night — read it from the start night.
  expectedPayDate?: string;
  // yyyy-MM-dd this booking was CREATED — stamped on direct bookings and on
  // AirBnB-synced ones alike. "" on anything that predates the field.
  //
  // It exists here to settle which of two bookings on the same room and night
  // is the live one: a guest cancels, another books the same night, and the
  // cancelled stay stays in the day's record. The newer booking is the one the
  // house is actually serving.
  bookedOn?: string;
  // A hand-entered AirBnB stay's code. A feed stay's is in `description`.
  confirmationCode?: string;
}

// Sum of a booking's extra fees — counted ONCE per stay (fees are stored on
// every night's copy but represent one whole-stay charge).
export const feesTotal = (fees?: feeType[] | null): number =>
  (fees ?? []).reduce((sum, f) => sum + (Number(f.amount) || 0), 0);
