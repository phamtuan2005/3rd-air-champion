import { describe, expect, it } from "vitest";
import { addDays, format, startOfToday } from "date-fns";
import { getCleaningItems } from "./cleaningTasks";
import { dayType } from "./types/dayType";

// The order rooms are listed to clean in.
//
// Written after 2026-12-05: Cozy's guest had a late checkout and new guests
// arriving that day, King's arrived on Monday. Cozy was listed before King, so
// the list sent the cleaner to a room the guest was still in. A late checkout
// this morning is cleaned LAST, whatever arrives after it.

const key = (d: Date) => format(d, "yyyy-MM-dd");
const today = startOfToday();
const lastNight = key(addDays(today, -1));

const stay = (roomId: string, start: string, end: string, extra: Record<string, unknown> = {}) =>
  ({
    id: `${roomId}-${start}`,
    room: { id: roomId, name: roomId, color: "" },
    startDate: `${start}T00:00:00.000Z`,
    endDate: `${end}T00:00:00.000Z`,
    reserved: false,
    numberOfGuests: 1,
    ...extra,
  }) as never;

const mapOf = (entries: [string, ReturnType<typeof stay>[]][]) => {
  const map = new Map<string, dayType>();
  for (const [date, bookings] of entries) {
    const day = map.get(date) ?? ({ date, bookings: [], blockedRooms: [] } as unknown as dayType);
    day.bookings.push(...(bookings as never[]));
    map.set(date, day);
  }
  return map;
};

describe("the order rooms are cleaned in", () => {
  it("cleans a late checkout last, even below a room arriving days later", () => {
    const t = key(today);
    const monday = key(addDays(today, 2));
    const map = mapOf([
      [
        lastNight,
        [
          stay("cute", lastNight, lastNight),
          stay("cozy", lastNight, lastNight, { lateCheckout: true }),
          stay("king", lastNight, lastNight),
        ],
      ],
      [t, [stay("cute", t, t, { earlyCheckin: true }), stay("cozy", t, t)]],
      [monday, [stay("king", monday, monday)]],
    ]);

    expect(getCleaningItems(map, {}).map((i) => i.booking.room.id)).toEqual(["cute", "king", "cozy"]);
  });

  it("does not sink a late checkout from an earlier day — that room is free now", () => {
    const twoNightsAgo = key(addDays(today, -2));
    const t = key(today);
    const tomorrow = key(addDays(today, 1));
    const map = mapOf([
      [twoNightsAgo, [stay("cozy", twoNightsAgo, twoNightsAgo, { lateCheckout: true })]],
      [lastNight, [stay("king", lastNight, lastNight)]],
      [t, [stay("cozy", t, t)]],
      [tomorrow, [stay("king", tomorrow, tomorrow)]],
    ]);

    expect(getCleaningItems(map, {}).map((i) => i.booking.room.id)).toEqual(["cozy", "king"]);
  });
});
