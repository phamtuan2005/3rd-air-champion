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
