import { nightlyRate } from "../shared/generated/util/airbnbPrice";
import { nightPrice } from "../shared/generated/util/nightPrice";
import Host from "../model/hostSchema";
import Guest from "../model/guestSchema";
import LastMinuteDeal from "../model/lastMinuteDealSchema";
import Room from "../model/roomSchema";
import { usualNightly } from "../shared/generated/util/loyaltyDiscount";
import { redirectHost } from "./hostRedirect";
import { addNights, houseToday, loadHouseNights } from "./houseNights";
import { phoneRegex } from "./usPhone";

// Which nights the host can put a price on, and which of them TiBook shows.
//
// Tonight and the next two nights were the only ones at first (2026-12-11): the
// three the To Do lists empty rooms for, and a lower price further out was
// thought to teach guests to wait. Since 2026-12-31 the host sets a price,
// higher or lower, on any night up to a year ahead, from TiMag's calendar
// (host: "when click on a day, if the room is still available, we should be
// able to set the price for it"); the shared rule for what a night then costs
// is util/nightPrice. DEAL_NIGHTS stays the window TiBook's deal STRIP speaks
// of, so far-off prices do not crowd it.
export const DEAL_NIGHTS = 3;
/** How far ahead a night's price can be set. */
export const PRICE_AHEAD_NIGHTS = 366;

export const dealNights = (today: string) => Array.from({ length: DEAL_NIGHTS }, (_, i) => addNights(today, i));

/** Whether a price can be put on the night of `night`: today up to a year ahead. */
export const canPriceNight = (night: unknown, today: string): boolean => {
  const n = String(night ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(n) && n >= today && n < addNights(today, PRICE_AHEAD_NIGHTS);
};

// Whole dollars, like every price a guest is quoted in TiBook, and never 0: a
// $0 deal would read as "Family, no charge", which is a different thing.
export const MAX_DEAL_PRICE = 10_000;
export const validDealPrice = (price: unknown): number | null => {
  const n = Number(price);
  return Number.isInteger(n) && n >= 1 && n <= MAX_DEAL_PRICE ? n : null;
};

export interface LiveDeal {
  room: string;
  night: string;
  price: number;
}

// The prices a guest can still take: from tonight on, for a room still free
// that night. A price on a room that has since been booked or held is left out
// rather than deleted, so the host's record of what they offered stays as it
// was. All of them, far nights too: TiBook's calendar, the booking and the
// connector price each night by them (util/nightPrice); TiBook's deal strip
// picks out the near, lower ones itself.
export const liveDeals = async (hostId: string, now = new Date()): Promise<LiveDeal[]> => {
  const today = houseToday(now);
  const deals: any[] = await LastMinuteDeal.find({ host: hostId, night: { $gte: today, $lt: addNights(today, PRICE_AHEAD_NIGHTS) } }).lean();
  if (deals.length === 0) return [];
  const host: any = await Host.findById(hostId).select("calendar").lean();
  if (!host?.calendar) return [];
  const last = deals.reduce((m: string, d: any) => (d.night > m ? d.night : m), today);
  const house = await loadHouseNights(hostId, host.calendar, today, addNights(last, 1), today);
  return deals
    .filter((d) => house.freeRoomsOn(d.night).some((r) => r.id === String(d.room)))
    .map((d) => ({ room: String(d.room), night: d.night, price: d.price }))
    .sort((a, b) => a.night.localeCompare(b.night) || a.room.localeCompare(b.room));
};

/** Whether a set price is a deal to a stranger: under the room's own rate that night. */
export const isDealFor = (room: { price?: number | null; peakPrice?: number | null }, d: { night: string; price: number }) =>
  d.price < nightlyRate(room, d.night);

/**
 * The deals that are one to this guest: under what they normally pay, loyalty
 * taken off (usualNightly). On every other night they pay their usual price. A
 * deal night never gets the loyalty discount too: that would be a discount on
 * a discount. Booking a request (util/autoBookRequest) and pricing one nobody
 * has answered (util/openRequests) both ask here, so they cannot disagree.
 */
export const dealsBelowUsual = <D extends { price: number }>(deals: D[], rate: number, loyaltyPerNight: unknown): D[] => {
  const usual = usualNightly(rate, Number(loyaltyPerNight) || 0);
  return deals.filter((d) => d.price < usual);
};

// Said on a booking request that lands on a deal, so the host confirming it
// sees the price they offered without having to remember it.
export const dealNote = (price: number, night: string) => `Last-minute deal: $${price} for the night of ${night}`;

// Not said to the host when this guest normally pays no more than the deal: the
// note reads as the price to charge.
export const dealForRequest = async (hostId: string, roomId: string, firstNight: string, guestPhone: string, now = new Date()) => {
  if (firstNight < houseToday(now)) return null;
  const deal: any = await LastMinuteDeal.findOne({ host: hostId, room: roomId, night: firstNight }).lean();
  if (!deal) return null;
  const [guest, room]: any[] = await Promise.all([
    Guest.findOne({ host: redirectHost(String(hostId)), phone: { $regex: phoneRegex(guestPhone) } }).select("pricing loyaltyDiscountPerNight").lean(),
    Room.findById(roomId).select("price peakPrice").lean(),
  ]);
  // A deal only where it is under what this guest pays that night
  // (util/nightPrice); a raised price is the night's price, not a deal.
  const own = guest?.pricing?.find((p: any) => String(p.room) === String(roomId))?.price;
  const night = nightPrice(room ?? {}, firstNight, deal.price, typeof own === "number" ? own : null, Number(guest?.loyaltyDiscountPerNight) || 0);
  if (!night.deal) return null;
  return { price: deal.price as number, night: deal.night as string };
};
