import { dayType } from "./types/dayType";
import { bookingType } from "./types/bookingType";
import { CleaningItem } from "./cleaningTasks";

// The few lines at the top of TiMag's To Do sheet: the day in one glance, before
// any tab is opened (host, 2026-12-11: "I want to have a summary of what todo").
//
// It replaces "min 3 before today's check-ins · max 4 total", which said the
// right thing in a way that had to be decoded, and which disagreed with the
// Cleaning tab's badge because the badge also counts extra jobs.
//
// Kept apart from the component so it can be tested: every number here is one
// somebody acts on, and a summary that miscounts is worse than none.

export type SummaryTab = "reminders" | "cleaning" | "payments";

export interface SummaryLine {
  text: string;
  // The tab a tap on this line opens. null = nothing to open.
  tab: SummaryTab | null;
  headline?: boolean;
  tone?: "urgent" | "warn" | "plain";
}

export interface TodaySummaryInput {
  monthMap: Map<string, dayType>;
  todayKey: string; // yyyy-MM-dd
  yesterdayKey: string; // yyyy-MM-dd — the last night of a stay leaving this morning
  cleaningItems: CleaningItem[];
  // Pending items that have no cleaner. The assignments live in the component,
  // so it counts them and passes the number in.
  unassignedRooms: number;
  extrasLeft: number;
  pendingReminders: number;
  overduePayments: number;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const nightKey = (d: string) => String(d).split("T")[0];

// One count per ROOM, not per row. A stay is written onto every night it
// covers, so rows are filtered to the night that matters (the start night for
// an arrival, the last night for a departure) — and a cancelled stay can stay
// in the day's record next to the booking that replaced it, which would count
// the same room twice.
const roomsWhere = (day: dayType | undefined, keep: (b: bookingType) => boolean) => {
  const rooms = new Set<string>();
  day?.bookings.forEach((b) => {
    if (b.room?.id && keep(b)) rooms.add(b.room.id);
  });
  return rooms.size;
};

// Held (reserved) stays count as arrivals and departures like any other: a hold
// is an unpaid stay, not a vacancy, and its room is cleaned the same way.
export const countCheckIns = (monthMap: Map<string, dayType>, todayKey: string) =>
  roomsWhere(monthMap.get(todayKey), (b) => nightKey(b.startDate) === todayKey);

export const countCheckOuts = (monthMap: Map<string, dayType>, yesterdayKey: string) =>
  roomsWhere(monthMap.get(yesterdayKey), (b) => nightKey(b.endDate) === yesterdayKey);

export const getTodaySummary = ({
  monthMap,
  todayKey,
  yesterdayKey,
  cleaningItems,
  unassignedRooms,
  extrasLeft,
  pendingReminders,
  overduePayments,
}: TodaySummaryInput): SummaryLine[] => {
  const pending = cleaningItems.filter((it) => !it.isCompleted);
  const due = pending.filter((it) => it.mustCleanToday).length;
  const rooms = pending.length;
  const early = pending.filter((it) => it.mustCleanToday && it.nextCheckIn?.earlyCheckin).length;
  const late = pending.filter((it) => it.vacatedToday && it.booking.lateCheckout).length;
  const checkIns = countCheckIns(monthMap, todayKey);
  const checkOuts = countCheckOuts(monthMap, yesterdayKey);

  const lines: SummaryLine[] = [];
  const nothingLeft = rooms === 0 && extrasLeft === 0 && pendingReminders === 0 && overduePayments === 0;

  // The headline is the one thing that cannot slip: a room someone arrives into.
  if (nothingLeft) {
    lines.push({ text: "All done for today", tab: null, headline: true, tone: "plain" });
  } else if (due > 0) {
    lines.push({ text: `Today: ${plural(due, "room")} due before check-in`, tab: "cleaning", headline: true, tone: "urgent" });
  } else if (rooms > 0) {
    lines.push({ text: `Today: ${plural(rooms, "room")} to clean, none due before check-in`, tab: "cleaning", headline: true, tone: "plain" });
  } else {
    lines.push({ text: "Today: all rooms clean", tab: null, headline: true, tone: "plain" });
  }

  // The rest of the cleaning, then who comes and goes. Said only where the
  // headline has not said it already.
  const work: string[] = [];
  if (due > 0 && rooms > due) work.push(`${plural(rooms, "room")} to clean in all`);
  if (extrasLeft > 0) work.push(`${work.length ? "plus " : ""}${plural(extrasLeft, "extra job")}`);
  const movement: string[] = [];
  if (checkIns > 0) movement.push(plural(checkIns, "check-in"));
  if (checkOuts > 0) movement.push(plural(checkOuts, "check-out"));
  const second = [work.join(", "), movement.join(", ")].filter(Boolean).join(" · ");
  if (second) lines.push({ text: second, tab: work.length ? "cleaning" : null, tone: "plain" });

  // What changes how the day is worked.
  const order: string[] = [];
  if (unassignedRooms > 0) order.push(`${plural(unassignedRooms, "room has", "rooms have")} no cleaner`);
  if (early > 0) order.push(`${plural(early, "early check-in")}, clean first`);
  if (late > 0) order.push(`${plural(late, "late checkout")}, cleaned last`);
  if (order.length) lines.push({ text: order.join(" · "), tab: "cleaning", tone: unassignedRooms > 0 ? "warn" : "plain" });

  if (pendingReminders > 0)
    lines.push({ text: `${plural(pendingReminders, "reminder")} to send for tomorrow`, tab: "reminders", tone: "plain" });

  if (overduePayments > 0)
    lines.push({ text: `${plural(overduePayments, "payment")} overdue`, tab: "payments", tone: "warn" });

  return lines;
};
