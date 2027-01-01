import { feesTotal } from "./types/bookingType";
import type { bookingType } from "./types/bookingType";
import type { dayType } from "./types/dayType";
import type { guestType } from "./types/guestType";
import type { roomType } from "./types/roomType";
import { requestPrice } from "./requestPrice";

// The nights and the money on a card in TiMag's Requests list.
//
// It multiplied the nights by one rate, the guest's or the room's Fri–Sun one,
// even for a stay already on the calendar. A Thursday in Cozy read $55 when
// the guest was told $64 (host, 2027-01-01). An accepted request now reads its
// booking: the nights at the price saved on it, plus its fees, where the
// Mon–Thu difference, a price the host set, a deal, loyalty and parking are
// kept. Any other request is priced as booking it would price it.

interface Asked {
  guestPhone: string;
  date: string;
  room: string;
  duration: number;
  status: string;
}

const digits = (phone?: string) => (phone ?? "").replace(/\D/g, "");

/**
 * The booking an accepted request became: this guest's, on the night they asked
 * to arrive, in the room asked for or the one the host moved them to.
 */
export const requestBooking = (req: Asked, monthMap: Map<string, dayType>): bookingType | undefined => {
  const theirs = (monthMap.get(req.date.slice(0, 10))?.bookings ?? []).filter(
    (b) => digits(b.guest?.phone) === digits(req.guestPhone),
  );
  return theirs.find((b) => b.room?.id === req.room) ?? theirs[0];
};

/**
 * An accepted request whose booking has since been taken off the calendar
 * earns nothing and is left out of both figures: the group read "$1,340" with
 * a row marked "unbooked" beside it.
 *
 * Touching nights are joined into one stay when they are booked, so two
 * requests can be one booking. It is counted once, nights and price, as the To
 * Do counts it.
 */
export const requestTotals = (
  group: Asked[],
  o: {
    getRoom: (id: string) => roomType | undefined;
    getGuest: (phone: string) => guestType | undefined;
    monthMap: Map<string, dayType>;
    /** The price the host set on a room's night, if any. */
    setPrice: (roomId: string, night: string) => number | undefined;
  },
): { nights: number; revenue: number } => {
  let nights = 0;
  let revenue = 0;
  const counted = new Set<string>();
  for (const req of group) {
    if (req.status === "confirmed") {
      const b = requestBooking(req, o.monthMap);
      if (!b) continue;
      const stay = `${b.room?.id}|${(b.startDate || req.date).slice(0, 10)}`;
      if (counted.has(stay)) continue;
      counted.add(stay);
      nights += b.duration;
      revenue += (b.price ?? 0) * b.duration + feesTotal(b.fees);
      continue;
    }
    const guest = o.getGuest(req.guestPhone);
    nights += req.duration;
    revenue += requestPrice({
      room: o.getRoom(req.room) ?? {},
      start: req.date,
      nights: req.duration,
      setOn: (night) => o.setPrice(req.room, night),
      ownRate: guest?.pricing.find((p) => p.room === req.room)?.price,
      loyaltyPerNight: guest?.loyaltyDiscountPerNight,
    });
  }
  return { nights, revenue: Math.round(revenue * 100) / 100 };
};
