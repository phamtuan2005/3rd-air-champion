import { describe, expect, it } from "vitest";
import {
  buildPeriodBookings,
  buildPeriodOverview,
  periodTotals,
  quarterPeriod,
  yearPeriod,
  sameDayLastYear,
  PeriodOverviewInput,
  periodLabel,
  quarterOf,
} from "./periodOverview";
import { bookingType } from "./types/bookingType";
import { dayType } from "./types/dayType";
import { roomType } from "./types/roomType";
import { MiscExpenseType } from "./miscOperations";

// The Quarterly and Yearly tabs' figures. A quarter or a year is months the
// host has already seen one at a time, so each case here is a way the total
// could stop adding up to them — or a house rule a long-period total is the
// first place to break.

const king = { id: "r1", name: "King", price: 100, roomCode: "", active: true } as roomType;
const queen = { id: "r2", name: "Queen", price: 80, roomCode: "", active: true } as roomType;

const booking = (over: Partial<bookingType> = {}): bookingType =>
  ({
    id: "b1",
    alias: "",
    price: 100,
    airbnbPrice: 0,
    fees: [],
    notes: "",
    earlyCheckin: false,
    lateCheckout: false,
    guest: { name: "Sean Yoo" },
    room: king,
    description: "",
    duration: 1,
    numberOfGuests: 1,
    startDate: "2026-01-01T00:00:00.000Z",
    endDate: "2026-01-02T00:00:00.000Z",
    airbnbBlocked: false,
    ...over,
  }) as bookingType;

// One Day doc per night, holding a copy of every booking that covers it — the
// way the calendar stores a stay.
const calendar = (
  stays: { b: bookingType; nights: string[] }[],
  blocks: { date: string; room: roomType }[] = [],
): Map<string, dayType> => {
  const map = new Map<string, dayType>();
  const dayFor = (k: string) => {
    if (!map.has(k))
      map.set(k, {
        id: k,
        blockedRooms: [],
        bookings: [],
        isBlocked: false,
        isAirBnB: false,
        date: new Date(`${k}T00:00:00Z`),
        numberOfGuests: 0,
      });
    return map.get(k)!;
  };
  stays.forEach(({ b, nights }) => nights.forEach((k) => dayFor(k).bookings.push(b)));
  blocks.forEach(({ date, room }) => dayFor(date).blockedRooms.push(room));
  return map;
};

const nightsFrom = (start: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(`${start}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });

const input = (over: Partial<PeriodOverviewInput> = {}): PeriodOverviewInput => ({
  period: yearPeriod(2026),
  todayKey: "2026-03-10",
  monthMap: new Map(),
  rooms: [king],
  charges: [],
  chargePattern: { perMonth: 0, months: 0 },
  cleaningCosts: [],
  miscExpenses: [],
  // King sells every night unless a test says otherwise.
  weekdayOdds: new Map([["r1", [1, 1, 1, 1, 1, 1, 1]]]),
  ...over,
});

describe("a year's money, night by night", () => {
  it("splits a New Year stay by night, and counts its fee and the stay in the year it started", () => {
    const b = booking({
      startDate: "2025-12-30T00:00:00.000Z",
      duration: 3,
      fees: [{ label: "Cleaning", amount: 40 }],
    });
    const monthMap = calendar([{ b, nights: ["2025-12-30", "2025-12-31", "2026-01-01"] }]);

    const y2025 = buildPeriodOverview(input({ period: yearPeriod(2025), monthMap, todayKey: "2026-06-15" }));
    expect(y2025.toDate.direct).toBe(240); // two nights + the fee once
    expect(y2025.toDate.stays).toBe(1);

    const y2026 = buildPeriodOverview(input({ period: yearPeriod(2026), monthMap, todayKey: "2026-06-15" }));
    expect(y2026.toDate.direct).toBe(100); // the third night, no second fee
    expect(y2026.toDate.stays).toBe(0); // the stay began last year
  });

  it("counts a $0 family stay as nights sold and never as missing money", () => {
    const b = booking({ price: 0, startDate: "2026-02-01T00:00:00.000Z", duration: 2 });
    const monthMap = calendar([{ b, nights: ["2026-02-01", "2026-02-02"] }]);
    const t = periodTotals(input({ monthMap }), "2026-02-01", "2026-02-28");
    expect(t.gross).toBe(0);
    expect(t.roomNights).toBe(2);
    expect(t.stays).toBe(1);
  });

  it("counts a held stay as occupied and leaves a blocked room out of what could sell", () => {
    const held = booking({ reserved: true, startDate: "2026-02-03T00:00:00.000Z" });
    const monthMap = calendar([{ b: held, nights: ["2026-02-03"] }], [{ date: "2026-02-03", room: queen }]);
    const t = periodTotals(input({ monthMap, rooms: [king, queen] }), "2026-02-03", "2026-02-03");
    expect(t.availableNights).toBe(1); // Queen was blocked
    expect(t.roomNights).toBe(1); // King is held, not free
  });

  it("splits gross into direct, AirBnB and guest charges", () => {
    const direct = booking({ startDate: "2026-01-05T00:00:00.000Z" });
    const air = booking({
      id: "b2",
      room: queen,
      guest: { name: "AirBnB" } as never,
      airbnbPrice: 300,
      duration: 2,
      startDate: "2026-01-05T00:00:00.000Z",
    });
    const monthMap = calendar([
      { b: direct, nights: ["2026-01-05"] },
      { b: air, nights: ["2026-01-05", "2026-01-06"] },
    ]);
    const t = buildPeriodOverview(
      input({ monthMap, rooms: [king, queen], charges: [{ date: "2026-01-20", amount: 50 }] }),
    ).toDate;
    expect(t.direct).toBe(100);
    expect(t.airbnb).toBe(300);
    expect(t.charges).toBe(50);
    expect(t.gross).toBe(450);
  });
});

describe("this year so far", () => {
  it("stops at today — a booked night next week is in March's gross but not in the year so far", () => {
    const later = booking({ startDate: "2026-03-20T00:00:00.000Z" });
    const monthMap = calendar([{ b: later, nights: ["2026-03-20"] }]);
    const y = buildPeriodOverview(input({ monthMap }));
    expect(y.toDateEnd).toBe("2026-03-10");
    expect(y.toDate.gross).toBe(0);
    expect(y.months[2].gross).toBe(100);
  });

  it("counts a monthly bill only once its day has come", () => {
    const rent: MiscExpenseType = {
      id: "m1",
      category: "utilities",
      label: "Internet",
      amount: 60,
      date: "2026-01-15",
      recurring: true,
      endMonth: "",
      note: "",
    };
    const y = buildPeriodOverview(input({ miscExpenses: [rent] }));
    expect(y.toDate.misc).toBe(120); // Jan 15 and Feb 15; Mar 15 is still to come
    expect(y.expected.misc).toBe(720); // and all twelve for the year
  });
});

describe("the year as it is expected to land", () => {
  // February: ten nights sold at $100 and $100 of cleaning — a 10% share.
  const feb = booking({ startDate: "2026-02-01T00:00:00.000Z", duration: 10 });
  const withHistory = () =>
    input({
      monthMap: calendar([{ b: feb, nights: nightsFrom("2026-02-01", 10) }]),
      cleaningCosts: [{ date: "2026-02-11", amount: 100 }],
    });

  it("leaves a finished month exactly as it happened", () => {
    const m = buildPeriodOverview(withHistory()).months[1];
    expect(m.ahead).toBe(false);
    expect(m.expectedGross).toBe(m.gross);
    expect(m.expectedGross).toBe(1000);
    expect(m.expectedNet).toBe(900);
  });

  it("expects a month ahead to sell its open nights and to need cleaning at the usual share", () => {
    const y = buildPeriodOverview(withHistory());
    expect(y.cleaningShare).toBeCloseTo(0.1);
    const may = y.months[4];
    expect(may.ahead).toBe(true);
    expect(may.gross).toBe(0); // nothing booked yet
    expect(may.expectedGross).toBe(31 * 100); // every night, at the room's rate
    expect(may.expectedCleaning).toBeCloseTo(310);
  });

  it("expects an open night to sell only as often as that weekday has lately", () => {
    // King sells weekends only. May 2026 has 5 Fridays and 5 Saturdays.
    const y = buildPeriodOverview({
      ...withHistory(),
      weekdayOdds: new Map([["r1", [0, 0, 0, 0, 0, 1, 1]]]),
    });
    expect(y.months[4].expectedGross).toBe(10 * 100);
  });

  it("expects nothing from a room with no recent nights to judge it by", () => {
    const y = buildPeriodOverview({ ...withHistory(), weekdayOdds: new Map() });
    expect(y.months[4].expectedGross).toBe(0);
  });

  it("expects the usual guest charges in a month ahead", () => {
    const y = buildPeriodOverview({ ...withHistory(), chargePattern: { perMonth: 25, months: 6 } });
    expect(y.months[4].expectedGross).toBe(31 * 100 + 25);
  });

  it("takes the This Month card's cleaning estimate for the month that card shows", () => {
    const y = buildPeriodOverview({ ...withHistory(), cleaningOverride: { month: "2026-03", amount: 55 } });
    expect(y.months[2].expectedCleaning).toBe(55);
  });

  it("charges no invented cleaning when there is no history to price it from", () => {
    const y = buildPeriodOverview(input());
    expect(y.cleaningShare).toBeNull();
    expect(y.months[4].expectedCleaning).toBe(0);
  });

  it("adds up from its months, so the year matches the Monthly Profit tab", () => {
    const y = buildPeriodOverview(withHistory());
    expect(y.expected.gross).toBeCloseTo(y.months.reduce((s, m) => s + m.expectedGross, 0));
    expect(y.expected.net).toBeCloseTo(y.months.reduce((s, m) => s + m.expectedNet, 0));
  });

  it("treats a past year as finished: what happened is what is expected", () => {
    const y = buildPeriodOverview({ ...withHistory(), todayKey: "2027-01-05" });
    expect(y.phase).toBe("past");
    expect(y.toDateEnd).toBe("2026-12-31");
    expect(y.expected.gross).toBe(y.toDate.gross);
  });
});

describe("the same day last year", () => {
  it("is the same date a year back", () => {
    expect(sameDayLastYear("2026-12-01")).toBe("2025-12-01");
  });

  it("stops on Feb 28 when last year had no Feb 29", () => {
    expect(sameDayLastYear("2028-02-29")).toBe("2027-02-28");
  });
});

describe("a year's bookings", () => {
  // February: King, a direct four-night stay; Queen, a two-night AirBnB stay
  // and one blocked night. March 20: King held for a guest, not yet paid.
  const kingStay = booking({ startDate: "2026-02-01T00:00:00.000Z", duration: 4 });
  const queenAir = booking({
    id: "b2",
    room: queen,
    guest: { name: "AirBnB" } as never,
    airbnbPrice: 240,
    duration: 2,
    startDate: "2026-02-10T00:00:00.000Z",
  });
  const held = booking({ id: "b3", reserved: true, startDate: "2026-03-20T00:00:00.000Z" });
  const year = (over: Partial<Parameters<typeof buildPeriodBookings>[0]> = {}) =>
    buildPeriodBookings({
      period: yearPeriod(2026),
      todayKey: "2026-03-10",
      rooms: [king, queen],
      monthMap: calendar(
        [
          { b: kingStay, nights: nightsFrom("2026-02-01", 4) },
          { b: queenAir, nights: nightsFrom("2026-02-10", 2) },
          { b: held, nights: ["2026-03-20"] },
        ],
        [{ date: "2026-02-20", room: queen }],
      ),
      ...over,
    });

  it("reads a month the way the Monthly Bookings tab does", () => {
    const feb = year().months[1];
    expect(feb.availableNights).toBe(28 * 2 - 1); // the blocked Queen night is off the market
    expect(feb.roomNights).toBe(6);
    expect(feb.airbnbShare).toBeCloseTo((2 / 6) * 100);
    expect(feb.stays).toBe(2);
    expect(feb.ahead).toBe(false);
  });

  it("counts stays by their first night and averages their full length", () => {
    const t = year().toDate;
    expect(t.stays).toBe(2);
    expect(t.stayNights / t.stays).toBe(3); // (4 + 2) / 2
  });

  it("puts a held stay after today on the books, not in the year so far", () => {
    const y = year();
    expect(y.toDate.roomNights).toBe(6);
    expect(y.aheadNights).toBe(1);
    expect(y.months[2].ahead).toBe(true);
    expect(y.months[2].roomNights).toBe(1);
  });

  it("gives each room its own nights, stays and income", () => {
    const rooms = year().rooms;
    const k = rooms.find((r) => r.room.id === "r1")!;
    const q = rooms.find((r) => r.room.id === "r2")!;
    expect([k.roomNights, k.stays, k.income]).toEqual([4, 1, 400]);
    expect([q.roomNights, q.stays, q.income]).toEqual([2, 1, 240]);
    expect(q.availableNights).toBe(k.availableNights - 1);
  });

  it("does not count a New Year stay as a new arrival in the year it runs into", () => {
    const ny = booking({ startDate: "2025-12-30T00:00:00.000Z", duration: 4 });
    const y = year({ monthMap: calendar([{ b: ny, nights: nightsFrom("2025-12-30", 4) }]) });
    expect(y.toDate.roomNights).toBe(2); // Jan 1 and Jan 2
    expect(y.toDate.stays).toBe(0);
  });

  it("compares with last year only when last year had nights", () => {
    expect(year().lastYear).toBeNull();
    const old = booking({ id: "b9", startDate: "2025-02-01T00:00:00.000Z" });
    const y = year({
      monthMap: calendar([
        { b: kingStay, nights: nightsFrom("2026-02-01", 4) },
        { b: old, nights: ["2025-02-01"] },
      ]),
    });
    expect(y.lastYear?.roomNights).toBe(1);
  });

  it("shows a year not started yet as what is booked for it so far", () => {
    const y = year({ todayKey: "2025-11-01" });
    expect(y.phase).toBe("future");
    expect(y.toDate.roomNights).toBe(0);
    expect(y.aheadNights).toBe(7);
    expect(y.rooms.find((r) => r.room.id === "r1")!.roomNights).toBe(5);
  });
});

describe("quarters", () => {
  // A stay across the Q1/Q2 boundary with a fee, plus one stay inside each of
  // Q2 and Q4 — enough for the quarters to have to add up to the year.
  const boundary = booking({
    startDate: "2026-03-30T00:00:00.000Z",
    duration: 4,
    fees: [{ label: "Parking", amount: 30 }],
  });
  const may = booking({ id: "b4", startDate: "2026-05-05T00:00:00.000Z", duration: 2 });
  const nov = booking({ id: "b5", room: queen, startDate: "2025-11-10T00:00:00.000Z", duration: 3 });
  const monthMap = calendar([
    { b: boundary, nights: nightsFrom("2026-03-30", 4) },
    { b: may, nights: nightsFrom("2026-05-05", 2) },
    { b: nov, nights: nightsFrom("2025-11-10", 3) },
  ]);
  const at = (todayKey: string) => ({ todayKey, monthMap, rooms: [king, queen] });

  it("adds up, Q1 to Q4, to the year — money and stays alike", () => {
    const today = "2026-12-20";
    const year = buildPeriodOverview(input({ ...at(today), period: yearPeriod(2026) }));
    const qs = [1, 2, 3, 4].map((q) => buildPeriodOverview(input({ ...at(today), period: quarterPeriod(2026, q) })));
    expect(qs.reduce((s, q) => s + q.toDate.gross, 0)).toBe(year.toDate.gross);
    expect(qs.reduce((s, q) => s + q.expected.net, 0)).toBeCloseTo(year.expected.net);
    expect(qs.reduce((s, q) => s + q.toDate.stays, 0)).toBe(year.toDate.stays);

    const bk = [1, 2, 3, 4].map((q) => buildPeriodBookings({ ...at(today), period: quarterPeriod(2026, q) }));
    const yearBk = buildPeriodBookings({ ...at(today), period: yearPeriod(2026) });
    expect(bk.reduce((s, q) => s + q.toDate.roomNights, 0)).toBe(yearBk.toDate.roomNights);
  });

  it("gives a stay across the quarter line its nights on both sides, its fee and arrival to the first", () => {
    const today = "2026-06-30";
    const q1 = buildPeriodOverview(input({ ...at(today), period: quarterPeriod(2026, 1) })).toDate;
    const q2 = buildPeriodOverview(input({ ...at(today), period: quarterPeriod(2026, 2) })).toDate;
    expect([q1.roomNights, q1.direct, q1.stays]).toEqual([2, 230, 1]); // Mar 30, 31 + the fee
    expect([q2.roomNights, q2.direct, q2.stays]).toEqual([4, 400, 1]); // Apr 1, 2 + the May stay
  });

  it("knows which quarters are over, under way and still to come", () => {
    const today = "2026-03-10";
    const q1 = buildPeriodBookings({ ...at(today), period: quarterPeriod(2026, 1) });
    const q2 = buildPeriodBookings({ ...at(today), period: quarterPeriod(2026, 2) });
    const q4 = buildPeriodBookings({ ...at(today), period: quarterPeriod(2025, 4) });
    expect([q1.phase, q2.phase, q4.phase]).toEqual(["current", "future", "past"]);
    expect(q1.toDateEnd).toBe("2026-03-10");
    expect(q1.aheadNights).toBe(2); // Mar 30 and 31 are booked, after today
    expect(q2.toDate.roomNights).toBe(0);
    expect(q2.aheadNights).toBe(4); // Apr 1, 2 and the two May nights
    expect(q4.toDateEnd).toBe("2025-12-31");
  });

  it("compares a quarter with the same quarter last year, cut at the same day", () => {
    const q4 = buildPeriodBookings({ ...at("2026-11-11"), period: quarterPeriod(2026, 4) });
    // Last year's Q4 to Nov 11: the Nov 10 stay's first two nights only.
    expect(q4.lastYear?.roomNights).toBe(2);
  });

  it("names its quarter", () => {
    expect(periodLabel(quarterPeriod(2026, 4))).toBe("Q4 2026");
    expect(periodLabel(yearPeriod(2026))).toBe("2026");
    expect(quarterOf("2026-07-01")).toBe(3);
  });
});
