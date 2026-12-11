import { addDays, format, parseISO } from "date-fns";

// A last-minute price on a room that is still empty tonight or in the next two
// nights (host, 2026-12-11: "How to sell it with last minute"). Set from the To
// Do in TiMag, shown on the room's card in TiBook. The backend keeps them
// (route/lastMinuteDealRoute) and only lists a deal while its room is free.

export interface Deal {
  room: string;
  night: string; // yyyy-MM-dd
  price: number;
}

export const dealKey = (room: string, night: string) => `${room}|${night}`;

export const dealsByKey = (deals: Deal[]) => new Map(deals.map((d) => [dealKey(d.room, d.night), d]));

// What the price box starts on: ten dollars under the room's own rate, the
// bottom of the range TiBook shows a stranger (util/priceRange), so the deal
// is visibly under anything a guest has been quoted. A room with no rate gets
// no suggestion, and the host types one.
export const DEAL_DISCOUNT = 10;
export const suggestDealPrice = (roomPrice: number | null | undefined): number | null => {
  const p = Number(roomPrice);
  if (!Number.isFinite(p) || p <= 0) return null;
  return Math.max(1, Math.round(p) - DEAL_DISCOUNT);
};

// Whole dollars from 1 up, as the backend takes them. null = not a price.
export const parseDealPrice = (typed: string): number | null => {
  const n = Number(String(typed).replace(/^\s*\$/, "").trim());
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : null;
};

export type DealWhen = "tonight" | "tomorrow" | "later";

export interface DealTag {
  when: DealWhen;
  /** M/d, for a night after tomorrow. */
  date: string;
  price: number;
}

// The tag on a TiBook room card: the room's soonest deal. Only a deal that is
// a better price than the guest already has: a returning guest on $55 is not
// told a $59 deal is one. Nights before today (a page left open overnight)
// are left out.
export const dealTagFor = (
  deals: Deal[],
  roomId: string,
  todayKey: string,
  guestRate?: number | null,
): DealTag | null => {
  const tomorrow = format(addDays(parseISO(todayKey), 1), "yyyy-MM-dd");
  const soonest = deals
    .filter((d) => d.room === roomId && d.night >= todayKey && (guestRate == null || d.price < guestRate))
    .sort((a, b) => a.night.localeCompare(b.night))[0];
  if (!soonest) return null;
  return {
    when: soonest.night === todayKey ? "tonight" : soonest.night === tomorrow ? "tomorrow" : "later",
    date: format(parseISO(soonest.night), "M/d"),
    price: soonest.price,
  };
};
