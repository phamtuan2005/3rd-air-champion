import { nightlyRate } from "../shared/generated/util/airbnbPrice";
import Host from "../model/hostSchema";
import Guest from "../model/guestSchema";
import LastMinuteDeal from "../model/lastMinuteDealSchema";
import Room from "../model/roomSchema";
import { usualNightly } from "../shared/generated/util/loyaltyDiscount";
import { redirectHost } from "./hostRedirect";
import { addNights, houseToday, loadHouseNights } from "./houseNights";
import { phoneRegex } from "./usPhone";

// Which nights a last-minute deal can be put on, and which deals TiBook shows.
//
// Tonight and the next two nights: the three the To Do lists empty rooms for.
// Further out a room is not last-minute, and a lower price there only teaches
// guests to wait for one.
export const DEAL_NIGHTS = 3;

export const dealNights = (today: string) => Array.from({ length: DEAL_NIGHTS }, (_, i) => addNights(today, i));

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

// The deals a guest can still take: on a deal night, for a room still free that
// night. A deal on a room that has since been booked or held is left out rather
// than deleted, so the host's record of what they offered stays as it was.
export const liveDeals = async (hostId: string, now = new Date()): Promise<LiveDeal[]> => {
  const today = houseToday(now);
  const nights = dealNights(today);
  const deals: any[] = await LastMinuteDeal.find({ host: hostId, night: { $in: nights } }).lean();
  if (deals.length === 0) return [];
  const host: any = await Host.findById(hostId).select("calendar").lean();
  if (!host?.calendar) return [];
  const house = await loadHouseNights(hostId, host.calendar, today, addNights(today, DEAL_NIGHTS), today);
  return deals
    .filter((d) => house.freeRoomsOn(d.night).some((r) => r.id === String(d.room)))
    .map((d) => ({ room: String(d.room), night: d.night, price: d.price }))
    .sort((a, b) => a.night.localeCompare(b.night) || a.room.localeCompare(b.room));
};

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
  if (!dealNights(houseToday(now)).includes(firstNight)) return null;
  const deal: any = await LastMinuteDeal.findOne({ host: hostId, room: roomId, night: firstNight }).lean();
  if (!deal) return null;
  const [guest, room]: any[] = await Promise.all([
    Guest.findOne({ host: redirectHost(String(hostId)), phone: { $regex: phoneRegex(guestPhone) } }).select("pricing loyaltyDiscountPerNight").lean(),
    Room.findById(roomId).select("price peakPrice").lean(),
  ]);
  // The room's rate THAT night without one of their own (util/airbnbPrice).
  const rate = guest?.pricing?.find((p: any) => String(p.room) === String(roomId))?.price ?? (room ? nightlyRate(room, firstNight) : undefined);
  if (typeof rate === "number" && dealsBelowUsual([deal], rate, guest?.loyaltyDiscountPerNight).length === 0) return null;
  return { price: deal.price as number, night: deal.night as string };
};
