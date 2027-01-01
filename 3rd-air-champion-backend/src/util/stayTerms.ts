import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { HOUSE_TIME_ZONE } from "./houseNights";
import { cancellationDeadlineLines, cancellationDeadlines } from "../shared/generated/util/cancellationPolicy";
import { nightlyRate, roomRates } from "../shared/generated/util/airbnbPrice";

/** A room as priced: its rate, and its Mon–Thu rate when it has one. */
export interface RatedRoom {
  price?: number | null;
  peakPrice?: number | null;
}

// What a stay at the house costs and until when it can be cancelled, as an
// agent compares stays: numbers and dates, not sentences to parse.
//
// Anh-Tuan asked (2026-12-17) for TiBook to be found and compared by a guest's
// assistant the way an Airbnb listing is. An assistant comparing two listings
// lines up a nightly price and a "free cancellation until" date; "flexible
// within $55–$65" (the old range) and "up to 7 days before check-in" leave it the sums, which
// it does badly across a month end or a time zone. The connector
// (route/assistantRoute) and the public JSON API (route/publicApiRoute) both
// answer from here, so the two cannot quote a guest different deadlines.

/** "Sun, Jan 24, 2027": the year too, since a stay can be up to a year out. */
export const dayWithYear = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

/**
 * The last second of a house day as an ISO time with its offset, e.g.
 * 2027-01-24T23:59:59-08:00. The offset is said because a deadline read in
 * the guest's own zone would be hours early or late (cancellationPolicy).
 */
export const endOfHouseDay = (key: string) =>
  formatInTimeZone(fromZonedTime(`${key}T23:59:59`, HOUSE_TIME_ZONE), HOUSE_TIME_ZONE, "yyyy-MM-dd'T'HH:mm:ssXXX");

export interface StayCancellation {
  full_refund_until: string;
  full_refund_until_time: string;
  half_refund_until: string | null;
  half_refund_until_time: string | null;
  refund_if_cancelled_today: "full" | "half" | "none";
  time_zone: string;
  in_words: string;
}

/**
 * The deadlines for a stay starting `checkIn`, or null while the host has not
 * set a policy: no deadline is better than a made-up one.
 */
export const stayCancellation = (
  host: { cancellationFullRefundDays?: number | null; cancellationHalfRefundDays?: number | null },
  checkIn: string,
  today: string,
): StayCancellation | null => {
  const full = host.cancellationFullRefundDays;
  const half = host.cancellationHalfRefundDays;
  if (full == null || half == null) return null;
  const d = cancellationDeadlines(checkIn, today, full, half);
  return {
    full_refund_until: d.fullRefundUntil,
    full_refund_until_time: endOfHouseDay(d.fullRefundUntil),
    half_refund_until: d.halfRefundUntil,
    half_refund_until_time: d.halfRefundUntil ? endOfHouseDay(d.halfRefundUntil) : null,
    refund_if_cancelled_today: d.today,
    time_zone: HOUSE_TIME_ZONE,
    in_words: cancellationDeadlineLines(d, half, dayWithYear).join(" "),
  };
};

/** A last-minute deal on one night of a stay (util/lastMinuteDeal). */
export interface NightDeal {
  night: string;
  price: number;
}

const cents = (x: number) => Math.round(x * 100) / 100;

/**
 * What a stranger is quoted for a stay, per night and for the whole stay, in
 * USD: the room's own rate (the public price since 2026-12-31, when booking
 * became instant at it; a $10 range before), with any last-minute deal night
 * at the deal. The min/max shape is kept so callers built on it still read it.
 *
 * Deals are here because the host put Chill on at $55 for tonight and TiBook
 * showed $55 while this said $60–$70 with no word of a deal (host,
 * 2026-12-18): a guest's assistant would have quoted the guest more than the
 * page did. The rule is TiBook's own for a guest with no rate yet (frontend
 * util/lastMinuteDeal stayPriceWithDeals): a deal night costs the deal, every
 * other night the room's rate, and with no rate only a stay made of deal nights has
 * a price at all. `deals` is the room's live deals (liveDeals), the list
 * TiBook draws its deal strip and room tags from, so the two cannot differ.
 *
 * `nights` as a count still works and prices no deals, for a caller with no
 * dates.
 */
export const stayPrice = (room: number | RatedRoom, nights: number | string[], deals: NightDeal[] = []) => {
  // A room's rate by the night (util/airbnbPrice nightlyRate): Mon–Thu nights
  // at its busy-night rate when the host pasted AirBnB's range (2026-12-31).
  const rated: RatedRoom = typeof room === "number" ? { price: room } : room;
  const rates = Number(rated.price) > 0 ? roomRates(rated) : [];
  const r = rates.length ? { min: Math.min(...rates), max: Math.max(...rates) } : null;
  const keys = Array.isArray(nights) ? nights : [];
  const count = Array.isArray(nights) ? nights.length : nights;
  const dealOn = new Map(deals.map((d) => [d.night, d.price]));
  const stayDeals = keys.filter((n) => dealOn.has(n)).map((n) => ({ night: n, price: dealOn.get(n)! }));
  const lowerDeals = stayDeals.filter((d) => !(Number(rated.price) > 0) || d.price < nightlyRate(rated, d.night));
  const rateOn = (n: string) => {
    const x = nightlyRate(rated, n);
    return { min: x, max: x };
  };

  if (stayDeals.length === 0) {
    if (!r) return null;
    // With dates, the stay's own nights; without, the room's lowest to highest.
    const perNight = keys.length ? keys.map(rateOn) : null;
    return {
      currency: "USD",
      per_night: perNight
        ? { min: Math.min(...perNight.map((p) => p.min)), max: Math.max(...perNight.map((p) => p.max)) }
        : { min: r.min, max: r.max },
      whole_stay: perNight
        ? { min: cents(perNight.reduce((s, p) => s + p.min, 0)), max: cents(perNight.reduce((s, p) => s + p.max, 0)), nights: count }
        : { min: cents(r.min * count), max: cents(r.max * count), nights: count },
      note: rates.length > 1
        ? "The room's nightly rate, the price a free room is booked at: the higher one on Monday to Thursday nights, the lower on Friday to Sunday. A returning guest's own rate can be lower; the confirmation text gives the exact price."
        : "The room's nightly rate, the price a free room is booked at. A returning guest's own rate can be lower; the confirmation text gives the exact price.",
    };
  }

  if (!r && stayDeals.length < count) return null;
  const perNight = keys.map((n) => (dealOn.has(n) ? { min: dealOn.get(n)!, max: dealOn.get(n)! } : rateOn(n)));
  const exact = stayDeals.length === count;
  return {
    currency: "USD",
    // For THESE nights: a one-night stay on a $55 deal is $55–$55, not the
    // room's usual rate, which is kept beside it as usual_per_night.
    per_night: { min: Math.min(...perNight.map((p) => p.min)), max: Math.max(...perNight.map((p) => p.max)) },
    whole_stay: {
      min: cents(perNight.reduce((s, p) => s + p.min, 0)),
      max: cents(perNight.reduce((s, p) => s + p.max, 0)),
      nights: count,
    },
    // Only the nights priced BELOW the room's rate are deals; since 2026-12-31
    // the host can also set a higher price on a night, which is simply that
    // night's price (util/nightPrice).
    last_minute_deals: lowerDeals,
    usual_per_night: r ? { min: r.min, max: r.max } : null,
    exact,
    note: lowerDeals.length === stayDeals.length
      ? exact
        ? "Exact: every night of this stay is a last-minute deal the host set, at the price shown."
        : "The last-minute deal nights are exact, at the price shown; the other nights are at the room's nightly rate."
      : exact
        ? "Exact: the host set the price of every night of this stay, at the price shown."
        : "The nights the host set a price on are exact, at the price shown; the other nights are at the room's nightly rate.",
  };
};

export type StayPrice = NonNullable<ReturnType<typeof stayPrice>>;
