// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/nightStatus.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { isBefore, startOfToday } from "date-fns";
import { dayType } from "./types/dayType";
import { roomType } from "./types/roomType";
import { nightPrice } from "./nightPrice";

// What the guest calendar says about one night: free, partly taken, sold out,
// blocked, gone, or not known yet.
//
// This was a function inside the month grid. It moved out when the calendar
// gained a day-by-day list, because the list has to answer "is this night
// free" and a second copy of the rule is how two screens end up disagreeing —
// the guest sees "3 rooms free" in one and "sold out" in the other
// (TIBOOK.md rule 1). Both views call this, so they cannot.

// "unknown": the rooms have not arrived yet. TiBook draws the month as soon as
// it knows the house, a moment before the rooms and nights load, and no rooms
// used to read as no rooms FREE: every night said "sold out" over "0 nights
// open" until they came (Anh-Tuan, 2026-12-29, while Dec 30 had a room left).
// Whoever read the page in that moment, a guest or an assistant, was told the
// house was full.
export type TileStatus = "available" | "partial" | "full" | "blocked" | "past" | "unknown";

export interface NightStatus {
  status: TileStatus;
  roomsLeft: number;
  // The rooms in scope a guest could still have that night, so the list can
  // name them rather than only count them.
  freeRooms: roomType[];
}

// The calendar's own key for a night — local date parts, as the grid builds
// its cells, so a key here finds the same day the grid would.
export const nightKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const nightStatus = (
  date: Date,
  scopedRooms: roomType[],
  monthMap: Map<string, dayType>,
  reservedMap?: Map<string, Set<string>>,
  today: Date = startOfToday(),
): NightStatus => {
  if (isBefore(date, today)) return { status: "past", roomsLeft: 0, freeRooms: [] };
  if (scopedRooms.length === 0) return { status: "unknown", roomsLeft: 0, freeRooms: [] };
  const dateKey = nightKey(date);
  const day = monthMap.get(dateKey);
  if (day?.isBlocked) return { status: "blocked", roomsLeft: 0, freeRooms: [] };
  // Unavailable = booked + reserved + host-blocked rooms. Per-room blocks live in day.blockedRooms
  // (day.isBlocked only covers whole-day blocks); without them, blocked rooms stayed bookable here.
  // A reserved (R) hold is an unpaid stay, not a vacancy — it counts as taken.
  const unavailableIds = new Set<string>(day?.bookings.map((b) => b.room?.id).filter(Boolean) as string[] ?? []);
  reservedMap?.get(dateKey)?.forEach((id) => unavailableIds.add(id));
  day?.blockedRooms?.forEach((r) => { if (r?.id) unavailableIds.add(r.id); });
  const freeRooms = scopedRooms.filter((r) => !unavailableIds.has(r.id));
  const roomsLeft = freeRooms.length;
  if (roomsLeft === 0) return { status: "full", roomsLeft: 0, freeRooms };
  if (roomsLeft < scopedRooms.length) return { status: "partial", roomsLeft, freeRooms };
  return { status: "available", roomsLeft, freeRooms };
};

/**
 * How many nights of a month still have a room free, for the line above the
 * grid ("3 nights open").
 *
 * Asked of nightStatus night by night, so the line and the grid cannot
 * disagree. HeroShell counted them itself: it had no "past" in it, so nights
 * already gone were counted as open ("2 nights open" over a December with one,
 * 2026-12-29), and it walked only the nights that have a record, while the
 * grid calls a night with no record free.
 */
export const openNightsIn = (
  month: Date,
  scopedRooms: roomType[],
  monthMap: Map<string, dayType>,
  reservedMap?: Map<string, Set<string>>,
  today: Date = startOfToday(),
): number => {
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  let open = 0;
  for (let d = 1; d <= last; d++) {
    const { status } = nightStatus(new Date(month.getFullYear(), month.getMonth(), d), scopedRooms, monthMap, reservedMap, today);
    if (status === "available" || status === "partial") open += 1;
  }
  return open;
};

// Whether TiBook offers a night for the guest's wish list (the ☆ on a
// sold-out tile, "tap to wish-list" in the day list).
//
// Only a night the guest cannot have: sold out or blocked, and NOT their own.
// Their own stay or hold makes a night "full" by the rule above — the hold
// counts as taken, as it must — so "full" alone is not enough. The month grid
// asked only that, and a guest's held King nights came up marked "sold out"
// with a ☆ to wish-list them (2026-12-01). Kept here, beside the rule that
// calls the night full, so the grid and the list cannot answer differently.
export const canWishListNight = (status: TileStatus, ownNight: boolean): boolean =>
  !ownNight && (status === "full" || status === "blocked");

// A night's price as the guest sees it, and whether it is a deal: a price the
// host set LOWER than that night's usual price (util/nightPrice). TiBook draws a
// deal's price in the deals' red (host, 2026-12-31: "If it is a deal, please
// show it as red color in the calendar cell"). One answer carries both, so the
// figure and its colour can never disagree.
export interface NightQuote {
  price: number;
  deal: boolean;
}

/**
 * What one room costs this guest on the night of `night`, and whether that is
 * a deal; null when the room has no price. The room picker shows it beside
 * each room, so the guest sees the price the moment they choose (host,
 * 2026-12-31: "the price should display right here when the user click").
 */
export const roomNightQuote = (
  room: roomType,
  night: string,
  myRates?: Map<string, number>,
  loyaltyPerNight?: number,
  // The prices the host set on room-nights, keyed "roomId|yyyy-MM-dd" (util/
  // lastMinuteDeal dealKey): since 2026-12-31 one can go on any night, higher
  // or lower, and the calendar shows what the night then costs (util/nightPrice).
  // Without them the calendar once said "$55" on a night the deals strip sold
  // at "$45" (host, 2026-12-31: "It is inconsistent").
  setPrices?: Map<string, number>,
): NightQuote | null => {
  const mine = myRates?.get(room.id);
  const p = nightPrice(room, night, setPrices?.get(`${room.id}|${night}`), mine ?? null, loyaltyPerNight);
  // A $0 own rate is family and counts; a $0 room price is a room not yet priced.
  if (mine == null && !(p.price > 0)) return null;
  return { price: p.price, deal: p.deal };
};

/**
 * What the cheapest free room costs this guest on the night of `night`
 * (yyyy-MM-dd), for the calendar to show under the date, and whether that
 * price is a deal; null when no free room has a price. One figure for the
 * night, not one per room (host, 2026-12-31). A room the guest has their own
 * rate for is that rate, loyalty taken off (usualNightly); any other room its
 * rate that night, Mon–Thu at its busy-night rate (util/airbnbPrice), or the
 * price the host set on it. A $0 family rate counts, and is the least.
 */
export const cheapestNightQuote = (
  freeRooms: roomType[],
  night: string,
  myRates?: Map<string, number>,
  loyaltyPerNight?: number,
  setPrices?: Map<string, number>,
): NightQuote | null => {
  let best: NightQuote | null = null;
  for (const r of freeRooms) {
    const q = roomNightQuote(r, night, myRates, loyaltyPerNight, setPrices);
    if (!q) continue;
    // Two rooms at the same price: it is a deal if either is one.
    if (!best || q.price < best.price || (q.price === best.price && q.deal)) best = q;
  }
  return best;
};

export const cheapestNightPrice = (...args: Parameters<typeof cheapestNightQuote>): number | null =>
  cheapestNightQuote(...args)?.price ?? null;

export const roomNightPrice = (...args: Parameters<typeof roomNightQuote>): number | null =>
  roomNightQuote(...args)?.price ?? null;
