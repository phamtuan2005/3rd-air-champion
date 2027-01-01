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

// Since 2026-12-31 the host can set a price on any night, higher or lower
// (host: "when click on a day, if the room is still available, we should be
// able to set the price for it"; util/nightPrice). The deal STRIP and the room
// card's deal tag still speak only of last-minute deals: a LOWER price on
// tonight or the next two nights, as they always did. A far-off or higher set
// price is that night's price on the calendar and in the estimate, not news.
export const DEAL_NIGHTS = 3;
export const isLastMinuteNight = (night: string, todayKey: string) =>
  night >= todayKey && night < format(addDays(parseISO(todayKey), DEAL_NIGHTS), "yyyy-MM-dd");

export const dealsByKey = (deals: Deal[]) => new Map(deals.map((d) => [dealKey(d.room, d.night), d]));

// What the price box starts on: ten dollars under the room's own rate, the
// price TiBook shows a stranger (util/priceRange), so the deal is visibly
// under anything a guest has been quoted. A room with no rate gets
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

// Today at the house, yyyy-MM-dd. A deal is for the house's tonight, and the
// server lists deals by the house's day; a guest in Vietnam or Korea during the
// house's evening is already a day ahead on their own clock, so reading their
// clock dropped tonight's deal and labelled tomorrow's "Tonight's deal".
// en-CA formats as yyyy-MM-dd.
export const HOUSE_TIME_ZONE = "America/Los_Angeles";
export const houseTodayKey = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: HOUSE_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

export type DealWhen = "tonight" | "tomorrow" | "later";

export interface DealTag {
  when: DealWhen;
  /** M/d, for a night after tomorrow. */
  date: string;
  price: number;
  /** The night, yyyy-MM-dd: what it is a deal against depends on the weekday (util/airbnbPrice). */
  night: string;
}

// The tag on a TiBook room card: the room's soonest deal. Only a deal that is
// a better price than the guest already has: a returning guest on $55 is not
// told a $59 deal is one. Nights before today (a page left open overnight)
// are left out.
export const dealTagFor = (
  deals: Deal[],
  roomId: string,
  todayKey: string,
  // What the guest pays that night without the set price: their own rate, or
  // for a stranger the room's rate that night (a set price above it is no deal).
  guestRate?: number | null | ((night: string) => number | null),
): DealTag | null => {
  const tomorrow = format(addDays(parseISO(todayKey), 1), "yyyy-MM-dd");
  const rateOn = (night: string) => (typeof guestRate === "function" ? guestRate(night) : guestRate ?? null);
  const soonest = deals
    .filter((d) => {
      const rate = rateOn(d.night);
      return d.room === roomId && isLastMinuteNight(d.night, todayKey) && (rate == null || d.price < rate);
    })
    .sort((a, b) => a.night.localeCompare(b.night))[0];
  if (!soonest) return null;
  return {
    when: soonest.night === todayKey ? "tonight" : soonest.night === tomorrow ? "tomorrow" : "later",
    date: format(parseISO(soonest.night), "M/d"),
    price: soonest.price,
    night: soonest.night,
  };
};

// A deal says its percent off beside its price only when it is more than this
// (host, 2026-12-29: "the user may get impressed with something like 20% off",
// "Larger than 10% needs to be shown", "Below than that hide"). A smaller deal
// still shows its price, just no percent.
export const PERCENT_OFF_OVER = 10;

/**
 * The percent off to print beside a deal, or null for none. `usual` is what
 * THIS guest would pay that night without the deal: their agreed rate less any
 * loyalty discount, or the room's own rate for a guest with none. That is the
 * bottom of the range a stranger sees and what the server books them at
 * (backend util/autoBookRequest); measured from the top, a $55 deal on a
 * $70-$80 room would claim 31% where the guest saves 21%.
 *
 * Rounded DOWN, so it never says more than the guest really saves. The
 * "more than 10%" is asked before rounding: 10.7% off shows, as "10% off".
 */
export const dealPercentOff = (price: number, usual: number | null | undefined): number | null => {
  // Cents, so the comparison and the rounding are on whole numbers.
  const was = Math.round(Number(usual) * 100);
  const off = was - Math.round(price * 100);
  if (!Number.isFinite(off) || was <= 0 || off * 100 <= PERCENT_OFF_OVER * was) return null;
  return Math.floor((off * 100) / was);
};

/**
 * A stay's price night by night, with deals. The host set $55 deals on Chill
 * and nothing in TiBook changed (2026-12-16): the request estimate priced every
 * night at the guest's own rate. A deal night now costs the deal — when it is
 * under the guest's rate, as on the card (dealTagFor). `rate` is what they
 * normally pay, loyalty taken off (usualNightly). A guest with no rate yet
 * gets a price only when EVERY night is a deal night; any other night is a
 * price the host has not set, so the stay has no total (null).
 */
export const stayPriceWithDeals = (
  deals: Deal[],
  roomId: string,
  startKey: string,
  nights: number,
  rateFor: number | null | ((night: string) => number | null),
  // A guest without their own rate: a set price is the night's price whether
  // lower or higher (util/nightPrice). A guest's own rate is only ever lowered.
  setReplaces = false,
): { total: number; dealNights: number } | null => {
  let total = 0;
  let dealNights = 0;
  for (let i = 0; i < nights; i++) {
    const night = format(addDays(parseISO(startKey.slice(0, 10)), i), "yyyy-MM-dd");
    // A rate by the night: a room's Mon–Thu rate differs from its Fri–Sun one
    // (util/airbnbPrice nightlyRate), so a deal is weighed against THAT night.
    const rate = typeof rateFor === "function" ? rateFor(night) : rateFor;
    const deal = deals.find((d) => d.room === roomId && d.night === night);
    if (deal && (rate == null || deal.price < rate)) {
      total += deal.price;
      dealNights += 1;
    } else if (deal && setReplaces) {
      total += deal.price;
    } else if (rate != null) {
      total += rate;
    } else {
      return null;
    }
  }
  // Cents: a rate less a loyalty discount need not be whole dollars.
  return { total: Math.round(total * 100) / 100, dealNights };
};
