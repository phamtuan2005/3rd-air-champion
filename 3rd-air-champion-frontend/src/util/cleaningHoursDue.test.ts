import { describe, expect, it } from "vitest";
import { cleaningsNeedingHours, countDaysNeedingHours, hoursWindowStart } from "./cleaningTasks";
import { dayType } from "./types/dayType";

// The number on Clean, and the list on Clean → Hours.
//
// Written after 2027-01-01, when Clean showed a 1 while Hours said "Nothing to
// record yet" with both of the day's cleaners already recorded, and closing and
// reopening the window did not clear it. The two had separate copies of the
// rule, and only the tab's knew that a day with its total in is finished.

const TODAY = "2027-01-01";

const stay = (roomId: string, lastNight: string) => ({
  id: `${roomId}-${lastNight}`,
  room: { id: roomId, name: roomId },
  startDate: `${lastNight}T00:00:00.000Z`,
  endDate: `${lastNight}T00:00:00.000Z`,
});
const nights = (byNight: Record<string, string[]>) =>
  new Map(
    Object.entries(byNight).map(([night, rooms]) => [
      night,
      { date: night, bookings: rooms.map((r) => stay(r, night)) } as unknown as dayType,
    ]),
  );
const cleaning = (cleaner: string, room: string, hours: number | null, date = TODAY) => ({
  date,
  hours,
  room: { id: room },
  cleaner: { id: cleaner },
});

describe("which cleanings still need hours", () => {
  const lastNight = nights({ "2026-12-31": ["king", "cozy", "cute"] });

  it("does not bring a recorded day back for a room added after its hours", () => {
    const assigned = [
      cleaning("ana", "king", 1),
      cleaning("maria", "cozy", 2.17),
      cleaning("maria", "cute", null),
    ];
    expect(cleaningsNeedingHours(assigned, lastNight, TODAY)).toEqual([]);
    expect(countDaysNeedingHours(assigned, lastNight, TODAY)).toBe(0);
  });

  it("still asks for a second cleaner's hours on a day the first has recorded", () => {
    const assigned = [cleaning("ana", "king", 1), cleaning("maria", "cozy", null)];
    expect(countDaysNeedingHours(assigned, lastNight, TODAY)).toBe(1);
  });

  it("counts a cleaner's day once however many rooms they did", () => {
    const assigned = [cleaning("maria", "cozy", null), cleaning("maria", "cute", null)];
    expect(cleaningsNeedingHours(assigned, lastNight, TODAY)).toHaveLength(2);
    expect(countDaysNeedingHours(assigned, lastNight, TODAY)).toBe(1);
  });

  it("asks for nothing when nobody checked out of the room that morning", () => {
    expect(countDaysNeedingHours([cleaning("maria", "queen", null)], lastNight, TODAY)).toBe(0);
  });

  it("waits for the morning to arrive", () => {
    const map = nights({ [TODAY]: ["king"] });
    const tomorrow = [cleaning("maria", "king", null, "2027-01-02")];
    expect(countDaysNeedingHours(tomorrow, map, TODAY)).toBe(0);
    expect(countDaysNeedingHours(tomorrow, map, "2027-01-02")).toBe(1);
  });
});

describe("the days Hours looks over", () => {
  it("reaches back to Sunday when the week began last month", () => {
    expect(hoursWindowStart(new Date(2027, 0, 1))).toBe("2026-12-27");
  });

  it("starts on the 1st once the week is inside the month", () => {
    expect(hoursWindowStart(new Date(2027, 0, 20))).toBe("2027-01-01");
  });
});
