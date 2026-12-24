import { describe, expect, it } from "vitest";
import { countCheckIns, countCheckOuts, emptyRoomsOn, getTodaySummary, TodaySummaryInput } from "./todaySummary";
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

const ROOMS = ["Chill", "Cozy", "Cute", "King", "Queen"].map((name) => ({ id: name, name, active: true }));
const TOMORROW = "2026-12-12";
const SUNDAY = "2026-12-13";

// Every room booked on the three nights the summary looks at, except those named.
const houseWith = (empty: Record<string, string[]> = {}) =>
  new Map(
    [TODAY, TOMORROW, SUNDAY].map((key) =>
      day(
        key,
        ROOMS.filter((r) => !(empty[key] ?? []).includes(r.id)).map((r) =>
          booking({ roomId: r.id, startDate: key, endDate: key }),
        ),
      ),
    ),
  );

describe("emptyRoomsOn", () => {
  it("names the active rooms nobody is booked into", () => {
    expect(emptyRoomsOn(houseWith({ [TODAY]: ["King", "Cute"] }), ROOMS, TODAY).map((r) => r.name)).toEqual(["Cute", "King"]);
  });

  it("counts a held stay as booked: a hold is not a vacancy", () => {
    const map = new Map([day(TODAY, ROOMS.map((r) => booking({ roomId: r.id, reserved: true })))]);
    expect(emptyRoomsOn(map, ROOMS, TODAY)).toEqual([]);
  });

  it("leaves out a room closed for the night, an inactive room and a closed night", () => {
    const [, d] = day(TODAY, []);
    const map = new Map([[TODAY, { ...d, blockedRooms: [{ id: "Chill" } as never] }]]);
    const rooms = ROOMS.map((r) => (r.id === "Cozy" ? { ...r, active: false } : r));
    expect(emptyRoomsOn(map, rooms, TODAY).map((r) => r.name)).toEqual(["Cute", "King", "Queen"]);
    expect(emptyRoomsOn(new Map([[TODAY, { ...d, isBlocked: true }]]), ROOMS, TODAY)).toEqual([]);
  });

  it("calls every room empty on a night nobody has booked yet", () => {
    expect(emptyRoomsOn(houseWith(), ROOMS, "2026-12-20")).toHaveLength(5);
  });
});

describe("getTodaySummary", () => {
  it("says all done when nothing is left", () => {
    expect(texts(input())).toEqual(["All done for today"]);
    expect(texts(input({ rooms: ROOMS, monthMap: houseWith() }))).toEqual(["Every room is booked and nothing is left to do"]);
  });

  it("leads with tonight's empty rooms, then the next two nights, then the day's jobs", () => {
    const due = item({ mustCleanToday: true, nextCheckInDate: TODAY });
    const lines = texts(
      input({
        rooms: ROOMS,
        monthMap: houseWith({ [TODAY]: ["King", "Cute"], [TOMORROW]: ["Queen"] }),
        cleaningItems: [due, due, due, item()],
        extrasLeft: 1,
        unassignedRooms: 1,
        pendingReminders: 2,
        overduePayments: 1,
      }),
    );
    expect(lines).toEqual([
      "Sell tonight: Cute and King not booked yet",
      "Tomorrow: Queen not booked · Sunday: all booked",
      "Get 3 rooms ready for today's arrivals, 4 to clean in all, plus 1 extra job",
      "Find a cleaner for 1 room",
      "Send 2 reminders for tomorrow",
      "Chase 1 overdue payment",
    ]);
  });

  it("answers the next two nights even when tonight is full", () => {
    const lines = getTodaySummary(input({ rooms: ROOMS, monthMap: houseWith({ [SUNDAY]: ["Chill", "Cozy", "Cute"] }) }));
    expect(lines.map((l) => l.text)).toEqual(["Tonight: every room is booked", "Tomorrow: all booked · Sunday: Chill, Cozy and Cute not booked"]);
    expect(lines[1].vacancy).toEqual([{ nightKey: SUNDAY, rooms: ["Chill", "Cozy", "Cute"].map((n) => ({ id: n, name: n })) }]);
  });

  it("hands each empty room to the line, for a selling action beside it", () => {
    const [top] = getTodaySummary(input({ rooms: ROOMS, monthMap: houseWith({ [TODAY]: ["King"] }) }));
    expect(top).toMatchObject({ headline: true, tone: "urgent", vacancy: [{ nightKey: TODAY, rooms: [{ id: "King", name: "King" }] }] });
  });

  it("counts rooms past four instead of naming them all", () => {
    const [top] = texts(input({ rooms: ROOMS, monthMap: houseWith({ [TODAY]: ROOMS.map((r) => r.id) }) }));
    expect(top).toBe("Sell tonight: 5 rooms not booked yet");
  });

  it("calls nothing empty while the calendar is still loading", () => {
    expect(texts(input({ rooms: ROOMS, cleaningItems: [item({ mustCleanToday: true })] }))).toEqual([
      "Get 1 room ready for today's arrivals",
    ]);
  });

  it("leaves ticked rooms out of every count", () => {
    const lines = texts(input({ cleaningItems: [item({ isCompleted: true, mustCleanToday: true })] }));
    expect(lines).toEqual(["All done for today"]);
  });

  it("does not repeat the room count when every room is due", () => {
    const lines = texts(input({ cleaningItems: [item({ mustCleanToday: true }), item({ mustCleanToday: true })] }));
    expect(lines).toEqual(["Get 2 rooms ready for today's arrivals"]);
  });

  it("says when nobody arrives into the rooms to clean", () => {
    expect(texts(input({ cleaningItems: [item()] }))).toEqual(["Clean 1 room, nobody arrives into it today"]);
  });

  it("names extra jobs on their own when every room is clean", () => {
    expect(texts(input({ extrasLeft: 2 }))).toEqual(["Do 2 extra cleaning jobs"]);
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
      "1 early check-in: clean that room first · 1 late checkout: clean that room last",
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
    expect(texts(input({ overduePayments: 1 }))).toContain("Chase 1 overdue payment");
    expect(texts(input()).join(" ")).not.toMatch(/payment/);
  });

  it("points each line at the tab it is about", () => {
    const lines = getTodaySummary(
      input({ cleaningItems: [item({ mustCleanToday: true })], pendingReminders: 1, overduePayments: 1 }),
    );
    expect(lines.map((l) => l.tab)).toEqual(["cleaning", "reminders", "payments"]);
  });
});

describe("booking requests", () => {
  it("asks for the answer before the cleaning, and for the money after it", () => {
    const lines = getTodaySummary(input({ cleaningItems: [item()], unansweredRequests: 1, unpaidRequests: 3 })).filter((l) => l.tab);
    expect(lines.map((l) => [l.text, l.tab])).toEqual([
      ["Answer 1 booking request", "requests"],
      ["Clean 1 room, nobody arrives into it today", "cleaning"],
      ["Check payment for 3 booked requests", "requests"],
    ]);
  });

  it("is not all done while a request is open", () => {
    expect(getTodaySummary(input({ unpaidRequests: 1 })).map((l) => l.text)).toEqual(["Check payment for 1 booked request"]);
  });
});
