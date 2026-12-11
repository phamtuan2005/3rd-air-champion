import { describe, expect, it } from "vitest";
import { countCheckIns, countCheckOuts, getTodaySummary, TodaySummaryInput } from "./todaySummary";
import { CleaningItem } from "./cleaningTasks";
import { dayType } from "./types/dayType";
import { bookingType } from "./types/bookingType";

// The summary at the top of TiMag's To Do (host, 2026-12-11). Each number in it
// is something the host or a cleaner acts on, so each is pinned here.

const TODAY = "2026-12-11";
const YESTERDAY = "2026-12-10";

const booking = (over: Partial<bookingType> & { roomId: string }): bookingType =>
  ({
    id: `${over.roomId}-${over.startDate}`,
    alias: "",
    price: 100,
    airbnbPrice: 0,
    notes: "",
    earlyCheckin: false,
    lateCheckout: false,
    guest: { id: "g1", name: "Sam" },
    room: { id: over.roomId, name: over.roomId },
    description: "",
    duration: 1,
    numberOfGuests: 1,
    startDate: TODAY,
    endDate: TODAY,
    airbnbBlocked: false,
    ...over,
  }) as unknown as bookingType;

const day = (key: string, bookings: bookingType[]): [string, dayType] => [
  key,
  { id: key, blockedRooms: [], bookings, isBlocked: false, isAirBnB: false, date: new Date(key + "T00:00:00Z"), numberOfGuests: 0 },
];

const item = (over: Partial<CleaningItem> = {}): CleaningItem => ({
  booking: booking({ roomId: "King", startDate: YESTERDAY, endDate: YESTERDAY }),
  checkoutKey: YESTERDAY,
  vacatedToday: true,
  isCompleted: false,
  completedDate: null,
  nextCheckIn: null,
  nextCheckInDate: null,
  mustCleanToday: false,
  ...over,
});

const input = (over: Partial<TodaySummaryInput> = {}): TodaySummaryInput => ({
  monthMap: new Map(),
  todayKey: TODAY,
  yesterdayKey: YESTERDAY,
  cleaningItems: [],
  unassignedRooms: 0,
  extrasLeft: 0,
  pendingReminders: 0,
  overduePayments: 0,
  ...over,
});

const texts = (i: TodaySummaryInput) => getTodaySummary(i).map((l) => l.text);

describe("countCheckIns / countCheckOuts", () => {
  it("counts a stay once, on its start night, not on every night it covers", () => {
    const stay = { roomId: "Queen", startDate: "2026-12-09", endDate: "2026-12-11" };
    const map = new Map([
      day("2026-12-09", [booking(stay)]),
      day(YESTERDAY, [booking(stay)]),
      day(TODAY, [booking(stay)]),
    ]);
    expect(countCheckIns(map, TODAY)).toBe(0);
    expect(countCheckOuts(map, YESTERDAY)).toBe(0);
  });

  it("counts a held stay as an arrival: a hold is not a vacancy", () => {
    const map = new Map([day(TODAY, [booking({ roomId: "Cute", startDate: TODAY, reserved: true })])]);
    expect(countCheckIns(map, TODAY)).toBe(1);
  });

  it("counts one arrival per room when a cancelled stay sits beside its replacement", () => {
    const map = new Map([
      day(TODAY, [
        booking({ roomId: "King", startDate: TODAY, id: "old" }),
        booking({ roomId: "King", startDate: TODAY, id: "new" }),
        booking({ roomId: "Queen", startDate: TODAY }),
      ]),
    ]);
    expect(countCheckIns(map, TODAY)).toBe(2);
  });

  it("reads a departure from the stay's last night, yesterday", () => {
    const map = new Map([day(YESTERDAY, [booking({ roomId: "Chill", startDate: "2026-12-08", endDate: YESTERDAY })])]);
    expect(countCheckOuts(map, YESTERDAY)).toBe(1);
  });

  it("takes dates with a time on them", () => {
    const map = new Map([day(TODAY, [booking({ roomId: "Cozy", startDate: TODAY + "T00:00:00.000Z" })])]);
    expect(countCheckIns(map, TODAY)).toBe(1);
  });
});

describe("getTodaySummary", () => {
  it("says all done when nothing is left", () => {
    expect(texts(input())).toEqual(["All done for today"]);
  });

  it("leads with the rooms due before check-in, then the rest of the day", () => {
    const due = item({ mustCleanToday: true, nextCheckInDate: TODAY });
    const lines = texts(
      input({
        cleaningItems: [due, due, due, item()],
        extrasLeft: 1,
        unassignedRooms: 1,
        pendingReminders: 2,
        monthMap: new Map([
          day(TODAY, [booking({ roomId: "King" }), booking({ roomId: "Queen" }), booking({ roomId: "Cute" })]),
          day(YESTERDAY, [
            booking({ roomId: "Chill", startDate: YESTERDAY, endDate: YESTERDAY }),
            booking({ roomId: "Cozy", startDate: YESTERDAY, endDate: YESTERDAY }),
          ]),
        ]),
      }),
    );
    expect(lines).toEqual([
      "Today: 3 rooms due before check-in",
      "4 rooms to clean in all, plus 1 extra job · 3 check-ins, 2 check-outs",
      "1 room has no cleaner",
      "2 reminders to send for tomorrow",
    ]);
  });

  it("leaves ticked rooms out of every count", () => {
    const lines = texts(input({ cleaningItems: [item({ isCompleted: true, mustCleanToday: true })] }));
    expect(lines).toEqual(["All done for today"]);
  });

  it("does not repeat the room count when every room is due", () => {
    const lines = texts(input({ cleaningItems: [item({ mustCleanToday: true }), item({ mustCleanToday: true })] }));
    expect(lines).toEqual(["Today: 2 rooms due before check-in"]);
  });

  it("names the rooms to clean when none is due today", () => {
    expect(texts(input({ cleaningItems: [item()] }))).toEqual(["Today: 1 room to clean, none due before check-in"]);
  });

  it("says rooms are clean but other work is left", () => {
    expect(texts(input({ extrasLeft: 2 }))).toEqual(["Today: all rooms clean", "2 extra jobs"]);
  });

  it("flags an early check-in and a late checkout, which change the order", () => {
    const early = item({
      mustCleanToday: true,
      nextCheckIn: booking({ roomId: "Queen", earlyCheckin: true }),
    });
    const late = item({
      booking: booking({ roomId: "Cozy", startDate: YESTERDAY, endDate: YESTERDAY, lateCheckout: true }),
    });
    expect(texts(input({ cleaningItems: [early, late] }))).toContain(
      "1 early check-in, clean first · 1 late checkout, cleaned last",
    );
  });

  it("only calls a late checkout one when the guest leaves this morning", () => {
    const older = item({
      vacatedToday: false,
      booking: booking({ roomId: "Cozy", startDate: "2026-12-07", endDate: "2026-12-08", lateCheckout: true }),
    });
    expect(texts(input({ cleaningItems: [older] })).join(" ")).not.toMatch(/late checkout/);
  });

  it("shows overdue payments only when there are some", () => {
    expect(texts(input({ overduePayments: 1 }))).toContain("1 payment overdue");
    expect(texts(input()).join(" ")).not.toMatch(/payment/);
  });

  it("points each line at the tab it is about", () => {
    const lines = getTodaySummary(
      input({ cleaningItems: [item({ mustCleanToday: true })], pendingReminders: 1, overduePayments: 1 }),
    );
    expect(lines.map((l) => l.tab)).toEqual(["cleaning", "reminders", "payments"]);
  });
});
