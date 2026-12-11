import Host from "../model/hostSchema";
import LastMinuteDeal from "../model/lastMinuteDealSchema";
import { addNights, houseToday, loadHouseNights } from "./houseNights";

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

// Said on a booking request that lands on a deal, so the host confirming it
// sees the price they offered without having to remember it.
export const dealNote = (price: number, night: string) => `Last-minute deal: $${price} for the night of ${night}`;

export const dealForRequest = async (hostId: string, roomId: string, firstNight: string, now = new Date()) => {
  if (!dealNights(houseToday(now)).includes(firstNight)) return null;
  const deal: any = await LastMinuteDeal.findOne({ host: hostId, room: roomId, night: firstNight }).lean();
  return deal ? { price: deal.price as number, night: deal.night as string } : null;
};
