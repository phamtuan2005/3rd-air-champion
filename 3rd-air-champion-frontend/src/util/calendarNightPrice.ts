import { nightlyRate } from "./airbnbPrice";
import { dealKey, type Deal } from "./lastMinuteDeal";

// The price written in an open room-night on TiMag's calendar: what TiBook
// charges a guest with no rate of their own for that room that night (host,
// 2026-12-31: "I thought that you would fill the empty room with price as
// well"). The prices follow AirBnB by weekday (util/airbnbPrice), so the host
// can no longer keep one figure per room in their head; this puts the figure
// where the room is free to sell.
//
// A price the host set on that room and night is what TiBook shows, so it
// wins, higher or lower (since 2026-12-31 one can go on any night; util/nightPrice).
// A past night is not for sale, and a room with no rate has nothing to say.
// Blocked nights never reach here: the grid draws no open box for them.

export const emptyNightPrice = (
  room: { id: string; price?: number | null; peakPrice?: number | null },
  night: string, // yyyy-MM-dd
  today: string, // yyyy-MM-dd, the house's day
  deals?: Map<string, Deal> | null,
): number | null => {
  if (night < today) return null;
  const deal = deals?.get(dealKey(room.id, night));
  if (deal && deal.price > 0) return deal.price;
  const rate = nightlyRate(room, night);
  return rate > 0 ? rate : null;
};
