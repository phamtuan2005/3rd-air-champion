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
}
