// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/types/roomType.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

export interface roomType {
  id: string;
  name: string;
  price: number;
  roomCode: string;
  color?: string;
  active: boolean;
  photos?: string[];
  airbnbUrl?: string;
  checkInInstructions?: string;
  /** The price AirBnB shows, typed in Rates; `price` is this less 15% (util/airbnbPrice). */
  airbnbPrice?: number | null;
  /** When it was typed, ISO. */
  airbnbPriceAt?: string | null;
  /** AirBnB's high end, for Mon–Thu nights; `airbnbPrice` is then the low end (util/airbnbPrice). */
  airbnbPeakPrice?: number | null;
  /** The TiBook rate on Mon–Thu nights; null when every night is `price`. */
  peakPrice?: number | null;
}
