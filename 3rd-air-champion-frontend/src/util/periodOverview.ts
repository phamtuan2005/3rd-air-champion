import { dayType } from "./types/dayType";
import { roomType } from "./types/roomType";
import { MiscExpenseType, isExpenseInMonth } from "./miscOperations";
import { ChargePattern, projectedMonthCharges } from "./chargeForecast";
import {
  bookingNightAmount,
  getDayGross,
  getRoomMonthEstimates,
  miscExpensesOn,
  monthDateKeys,
} from "./profit";

// TiMag's quarters and years: what the house earned and booked over a run of
// whole months, and what the rest of that run is expected to bring.
//
// Built ONLY from the formulas the other Stats tabs already use — getDayGross
// for a night's money, getRoomMonthEstimates for an open night's worth,
// projectedMonthCharges for charges still to come, isExpenseInMonth and
// miscExpensesOn for bills. A quarter or a year is months the host has already
// seen one at a time, and the first thing anyone does with the total is add the
// months up to check it. A second formula here would eventually disagree with
// the Monthly tabs, and the host would stop trusting both.
//
// One module for both periods, rather than a yearly copy and a quarterly copy:
// Q4 and the year it ends must count a night by the same rule, or Q1–Q4 will
// not add up to the year.
//
// Everything is keyed by yyyy-MM-dd strings and never passes through a Date, so
// no timezone can move a night from Dec 31 into the next year.

// A run of whole months: a year is 12 from January, a quarter 3 from
// January, April, July or October.
export interface Period {
  firstMonth: string; // yyyy-MM
  months: number;
}

export const yearPeriod = (year: number): Period => ({ firstMonth: `${year}-01`, months: 12 });

export const quarterPeriod = (year: number, quarter: number): Period => ({
  firstMonth: `${year}-${String(3 * (quarter - 1) + 1).padStart(2, "0")}`,
  months: 3,
});

// 1–4, for a yyyy-MM or yyyy-MM-dd key.
export const quarterOf = (key: string): number => Math.floor((Number(key.slice(5, 7)) - 1) / 3) + 1;

// "2026" or "Q4 2026".
export const periodLabel = (p: Period): string =>
  p.months === 12 ? p.firstMonth.slice(0, 4) : `Q${quarterOf(p.firstMonth)} ${p.firstMonth.slice(0, 4)}`;

// The same period one year earlier — last year's Q4 for this year's Q4.
export const periodYearBefore = (p: Period): Period => ({
  firstMonth: `${Number(p.firstMonth.slice(0, 4)) - 1}${p.firstMonth.slice(4)}`,
  months: p.months,
});

// yyyy-MM, `n` months before `monthKey` (negative n: after).
const monthsBefore = (monthKey: string, n: number) => {
  const [y, m] = monthKey.split("-").map(Number);
  const idx = y * 12 + (m - 1) - n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
};

export const periodMonthKeys = (p: Period): string[] =>
  Array.from({ length: p.months }, (_, i) => monthsBefore(p.firstMonth, -i));

export const periodStart = (p: Period) => `${p.firstMonth}-01`;
const periodEnd = (p: Period) => {
  const keys = monthDateKeys(monthsBefore(p.firstMonth, -(p.months - 1)));
  return keys[keys.length - 1];
};

export type Phase = "past" | "current" | "future";
// "past": over, every figure actual. "current": today is inside it. "future":
// nothing has happened yet, so only expected or booked-so-far figures mean
// anything.
const phaseOf = (p: Period, todayKey: string): Phase =>
  periodEnd(p) < todayKey ? "past" : periodStart(p) > todayKey ? "future" : "current";

export interface CostItem {
  date: string; // yyyy-MM-dd the cost belongs to
  amount: number;
}

export interface PeriodMonth {
  month: string; // yyyy-MM
  // The current month or a later one, so its expected figures include nights
  // not sold yet and costs not incurred yet. A past month's expected figures
  // are its actual ones.
  ahead: boolean;
  direct: number; // booked direct income (rates + a stay's fees once)
  airbnb: number; // AirBnB payouts, spread over their nights
  charges: number; // guest charges recorded (cancellation fees, damage)
  gross: number; // direct + airbnb + charges — everything booked or recorded
  expectedGross: number; // gross + open nights expected to sell + charges expected
  cleaning: number; // recorded cleaning pay, including baseline hours
  expectedCleaning: number;
  misc: number; // bills landing in the month, recurring ones included
  net: number; // gross − cleaning − misc
  expectedNet: number;
}

export interface PeriodTotals {
  direct: number;
  airbnb: number;
  charges: number;
  gross: number;
  cleaning: number;
  misc: number;
  net: number;
  roomNights: number; // nights a room was occupied, held stays included
  availableNights: number; // room-nights the house could sell (blocked ones excluded)
  airbnbNights: number; // of roomNights, those sold through AirBnB
  stays: number; // stays that STARTED in the period
  stayNights: number; // the full length of those stays, for the average stay
}

export interface PeriodOverview {
  period: Period;
  phase: Phase;
  months: PeriodMonth[];
  // From the period's first day through today (or all of it, once over). Cut
  // by DATE, not by month, so income from nights still to come is never set
  // against costs already paid — the mismatch the This Month card was once
  // rebuilt to stop.
  toDate: PeriodTotals;
  toDateEnd: string; // yyyy-MM-dd the toDate figures run through
  // The whole period as it is expected to land: actual months plus estimates.
  expected: { gross: number; cleaning: number; misc: number; net: number };
  // Cleaning as a share of gross over the last twelve finished months — how
  // months ahead are charged for cleanings nobody has worked yet. Null with no
  // history to go on, in which case months ahead carry recorded cleaning only.
  cleaningShare: number | null;
}

export interface PeriodOverviewInput {
  period: Period;
  todayKey: string; // yyyy-MM-dd
  monthMap: Map<string, dayType>;
  rooms: roomType[];
  charges: CostItem[];
  chargePattern: ChargePattern;
  cleaningCosts: CostItem[]; // recorded hours × rate, and baseline pay on the 1st of its month
  miscExpenses: MiscExpenseType[];
  // How often each room sells on each weekday lately (getRoomWeekdayOdds).
  // Passed in rather than worked out here because it is measured back from the
  // real today, and a test needs to pin it.
  weekdayOdds: Map<string, number[]>;
  // The This Month card's cleaning estimate for the month it shows. That card
  // prices each remaining turnover one by one, which is better than a share of
  // gross; using it keeps one month from reading two ways on two tabs, the same
  // reason the Monthly Profit tab takes it.
  cleaningOverride?: { month: string; amount: number };
}

const sumBy = (items: CostItem[], keep: (date: string) => boolean) =>
  items.reduce((s, c) => (keep(c.date) ? s + (Number(c.amount) || 0) : s), 0);

// The same calendar day one year earlier, for a like-for-like comparison. Feb 29
// becomes Feb 28: the comparison should stop on the last day that year had.
export const sameDayLastYear = (dateKey: string): string => {
  const y = Number(dateKey.slice(0, 4)) - 1;
  const [m, d] = [Number(dateKey.slice(5, 7)), Number(dateKey.slice(8, 10))];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
};

// Money and nights between two dates, inclusive. Shared by "so far" and "last
// year to the same day", and by the profit and booking tabs, so every figure
// counts a night by one rule.
export const periodTotals = (
  input: Pick<PeriodOverviewInput, "monthMap" | "rooms" | "charges" | "cleaningCosts" | "miscExpenses">,
  fromKey: string,
  toKey: string,
): PeriodTotals => {
  const out: PeriodTotals = {
    direct: 0,
    airbnb: 0,
    charges: 0,
    gross: 0,
    cleaning: 0,
    misc: 0,
    net: 0,
    roomNights: 0,
    availableNights: 0,
    airbnbNights: 0,
    stays: 0,
    stayNights: 0,
  };
  if (toKey < fromKey) return out;
  const active = input.rooms.filter((r) => r.active);
  const inRange = (k: string) => k >= fromKey && k <= toKey;

  for (let mk = fromKey.slice(0, 7); mk <= toKey.slice(0, 7); mk = monthsBefore(mk, -1)) {
    for (const dateKey of monthDateKeys(mk)) {
      if (!inRange(dateKey)) continue;
      const day = input.monthMap.get(dateKey);
      const g = getDayGross(day, dateKey);
      out.direct += g.direct;
      out.airbnb += g.airbnb;
      out.misc += miscExpensesOn(input.miscExpenses, dateKey).reduce(
        (s, e) => s + (Number(e.amount) || 0),
        0,
      );
      // Occupancy over the rooms the house sells now, the same base as the
      // Monthly Bookings tab. A held (reserved) stay is a booking, so it
      // counts as occupied — it is an unpaid stay, not a vacancy.
      for (const room of active) {
        const blocked = day ? day.isBlocked || day.blockedRooms?.some((r) => r?.id === room.id) : false;
        if (blocked) continue;
        out.availableNights++;
        const b = day?.bookings.find((x) => x.room?.id === room.id);
        if (b) {
          out.roomNights++;
          if (b.guest.name === "AirBnB") out.airbnbNights++;
        }
      }
      // A stay is written onto every night it covers, so it is counted on
      // the night it STARTS and nowhere else. Its length comes with it — a
      // stay into the next period still counts all its nights here, because
      // "how long do guests stay" is a question about stays, not calendars.
      day?.bookings.forEach((b) => {
        if (b.room && b.startDate.split("T")[0] === dateKey) {
          out.stays++;
          out.stayNights += b.duration || 1;
        }
      });
    }
  }
  out.charges = sumBy(input.charges, inRange);
  out.cleaning = sumBy(input.cleaningCosts, inRange);
  out.gross = out.direct + out.airbnb + out.charges;
  out.net = out.gross - out.cleaning - out.misc;
  return out;
};

// The "so far" window: period start through today, all of it once over, and
// nothing before it starts.
const toDateRange = (p: Period, phase: Phase, todayKey: string) => {
  const end = phase === "current" ? todayKey : periodEnd(p);
  return { end, totalsTo: phase === "future" ? "0000-00-00" : end };
};

export const buildPeriodOverview = (input: PeriodOverviewInput): PeriodOverview => {
  const { period, todayKey, monthMap, rooms } = input;
  const currentMonth = todayKey.slice(0, 7);
  const phase = phaseOf(period, todayKey);

  // Recorded money by month: one pass over the nights each month holds.
  const actualMonth = (mk: string) => {
    let direct = 0;
    let airbnb = 0;
    for (const dateKey of monthDateKeys(mk)) {
      const g = getDayGross(monthMap.get(dateKey), dateKey);
      direct += g.direct;
      airbnb += g.airbnb;
    }
    const charges = sumBy(input.charges, (d) => d.slice(0, 7) === mk);
    const cleaning = sumBy(input.cleaningCosts, (d) => d.slice(0, 7) === mk);
    const misc = input.miscExpenses
      .filter((e) => isExpenseInMonth(e, mk))
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);
    return { direct, airbnb, charges, gross: direct + airbnb + charges, cleaning, misc };
  };

  // Cleaning share from the twelve finished months before this one. Cleaning
  // follows turnovers and turnovers follow nights sold, so its share of gross is
  // steady enough to charge a month that has not been cleaned yet. Without it a
  // month ahead carries no cleaning at all, and the expected net reads high by
  // every cleaning still to come.
  let histGross = 0;
  let histCleaning = 0;
  for (let i = 1; i <= 12; i++) {
    const a = actualMonth(monthsBefore(currentMonth, i));
    histGross += a.gross;
    histCleaning += a.cleaning;
  }
  const cleaningShare = histGross > 0 && histCleaning > 0 ? histCleaning / histGross : null;

  const months: PeriodMonth[] = periodMonthKeys(period).map((mk) => {
    const a = actualMonth(mk);
    const ahead = mk >= currentMonth;
    if (!ahead) {
      const net = a.gross - a.cleaning - a.misc;
      return {
        month: mk,
        ahead,
        ...a,
        expectedGross: a.gross,
        expectedCleaning: a.cleaning,
        net,
        expectedNet: net,
      };
    }
    // Open nights from today on, at the room estimator's rate, weighted by how
    // often that room sells on that weekday — the expected value the day view
    // puts on an open room (getOpenRoomProjections).
    //
    // NOT the This Month card's figure, which counts every open night as sold.
    // That is a fair ceiling for the month in hand, but over the months ahead
    // it expects a full house every night, and a year built on it lands far
    // above anything the house has actually had.
    let openNights = 0;
    for (const e of getRoomMonthEstimates(monthMap, rooms, mk, todayKey)) {
      const odds = input.weekdayOdds.get(e.room.id);
      if (!odds) continue; // a room with no recent nights has no rate of selling to go on
      for (const dateKey of e.unbookedDates) {
        openNights += e.avgNightlyRate * odds[new Date(`${dateKey}T00:00:00`).getDay()];
      }
    }
    const charges = projectedMonthCharges(a.charges, input.chargePattern, mk, todayKey);
    const expectedGross = a.direct + a.airbnb + charges + openNights;
    const expectedCleaning =
      input.cleaningOverride?.month === mk
        ? input.cleaningOverride.amount
        : cleaningShare != null
          ? Math.max(a.cleaning, cleaningShare * expectedGross)
          : a.cleaning;
    return {
      month: mk,
      ahead,
      ...a,
      expectedGross,
      expectedCleaning,
      net: a.gross - a.cleaning - a.misc,
      expectedNet: expectedGross - expectedCleaning - a.misc,
    };
  });

  const sum = (f: (m: PeriodMonth) => number) => months.reduce((s, m) => s + f(m), 0);
  const expected = {
    gross: sum((m) => m.expectedGross),
    cleaning: sum((m) => m.expectedCleaning),
    misc: sum((m) => m.misc),
    net: sum((m) => m.expectedNet),
  };

  // In a current period "so far" ends today; today's night is already booked
  // or not, so it counts.
  const { end, totalsTo } = toDateRange(period, phase, todayKey);
  const toDate = periodTotals(input, periodStart(period), totalsTo);

  return { period, phase, months, toDate, toDateEnd: end, expected, cleaningShare };
};

// ── Bookings over a period ───────────────────────────────────────────────────
//
// The Quarterly and Yearly Bookings tabs: how full the house was, how long
// guests stayed, and through which door they came. Counted on the same rules
// as the Monthly Bookings tab — a night is occupied if any stay holds the room,
// held (reserved) stays included; a blocked room-night is off the market, not
// empty — so a month here reads exactly as it does there.

export interface PeriodBookingMonth {
  month: string; // yyyy-MM
  // Current or later: its nights are only what is booked so far, so its
  // occupancy can still rise. Shown as "on the books", never as a result.
  ahead: boolean;
  roomNights: number;
  availableNights: number;
  occupancy: number; // %, 0 with nothing to sell
  airbnbShare: number; // % of roomNights sold through AirBnB
  stays: number;
}

export interface RoomPeriod {
  room: roomType;
  roomNights: number;
  availableNights: number;
  occupancy: number; // %
  income: number; // the room's own nights, fees once — no guest charges, which belong to no room
  stays: number;
}

export interface PeriodBookings {
  period: Period;
  phase: Phase;
  toDateEnd: string;
  months: PeriodBookingMonth[];
  toDate: PeriodTotals; // period start through today (or all of a past period)
  // The same period last year, to the same day. Null when it had no nights at
  // all, so a first year is not reported as an infinite rise.
  lastYear: PeriodTotals | null;
  // Room-nights already sold for the rest of the period — the house's pipeline.
  aheadNights: number;
  // Per room over the same window as toDate; for a period not started yet,
  // over all of it as booked so far.
  rooms: RoomPeriod[];
}

const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);

const nextDayKey = (dateKey: string) => {
  const [y, m, d] = dateKey.split("-").map(Number);
  const n = new Date(Date.UTC(y, m - 1, d + 1));
  return `${n.getUTCFullYear()}-${String(n.getUTCMonth() + 1).padStart(2, "0")}-${String(n.getUTCDate()).padStart(2, "0")}`;
};

export const buildPeriodBookings = (input: {
  period: Period;
  todayKey: string;
  monthMap: Map<string, dayType>;
  rooms: roomType[];
}): PeriodBookings => {
  const { period, todayKey, monthMap, rooms } = input;
  // Bookings need no money but the nights; periodTotals is shared so a night
  // is counted by one rule on the profit and booking tabs alike.
  const nightsOnly = { monthMap, rooms, charges: [], cleaningCosts: [], miscExpenses: [] };
  const phase = phaseOf(period, todayKey);
  const currentMonth = todayKey.slice(0, 7);
  const start = periodStart(period);
  const end = periodEnd(period);
  const { end: toDateEnd, totalsTo } = toDateRange(period, phase, todayKey);

  const months = periodMonthKeys(period).map((mk) => {
    const keys = monthDateKeys(mk);
    const t = periodTotals(nightsOnly, keys[0], keys[keys.length - 1]);
    return {
      month: mk,
      ahead: mk >= currentMonth,
      roomNights: t.roomNights,
      availableNights: t.availableNights,
      occupancy: pct(t.roomNights, t.availableNights),
      airbnbShare: pct(t.airbnbNights, t.roomNights),
      stays: t.stays,
    };
  });

  const toDate = periodTotals(nightsOnly, start, totalsTo);
  const prev =
    phase === "future"
      ? null
      : periodTotals(nightsOnly, periodStart(periodYearBefore(period)), sameDayLastYear(toDateEnd));
  const lastYear = prev && prev.roomNights > 0 ? prev : null;

  const aheadFrom = phase === "future" ? start : nextDayKey(todayKey);
  const aheadNights = phase === "past" ? 0 : periodTotals(nightsOnly, aheadFrom, end).roomNights;

  const [from, to] = phase === "future" ? [start, end] : [start, toDateEnd];
  const roomRows = rooms
    .filter((r) => r.active)
    .map((room) => {
      let roomNights = 0;
      let availableNights = 0;
      let income = 0;
      let stays = 0;
      for (const mk of periodMonthKeys(period)) {
        for (const dateKey of monthDateKeys(mk)) {
          if (dateKey < from || dateKey > to) continue;
          const day = monthMap.get(dateKey);
          if (day && (day.isBlocked || day.blockedRooms?.some((r) => r?.id === room.id))) continue;
          availableNights++;
          const held = day?.bookings.filter((b) => b.room?.id === room.id) ?? [];
          if (held.length > 0) roomNights++;
          for (const b of held) {
            income += bookingNightAmount(b, dateKey);
            if (b.startDate.split("T")[0] === dateKey) stays++;
          }
        }
      }
      return { room, roomNights, availableNights, occupancy: pct(roomNights, availableNights), income, stays };
    })
    .sort((a, b) => b.occupancy - a.occupancy);

  return { period, phase, toDateEnd, months, toDate, lastYear, aheadNights, rooms: roomRows };
};
