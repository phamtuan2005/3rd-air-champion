import { addDays, format, parseISO } from "date-fns";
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

export type SummaryTab = "reminders" | "cleaning" | "requests" | "payments";

export interface SummaryLine {
  text: string;
  // The tab a tap on this line opens. null = nothing to open.
  tab: SummaryTab | null;
  headline?: boolean;
  tone?: "urgent" | "warn" | "plain";
  // On a line about empty rooms: which night and which rooms, so a selling
  // action (a last-minute price, an extra night offered to a guest leaving)
  // can sit beside each room without the component working it out again.
  vacancy?: NightVacancy[];
}

export interface SummaryRoom {
  id: string;
  name: string;
}

export interface NightVacancy {
  nightKey: string; // yyyy-MM-dd
  rooms: SummaryRoom[];
}

export interface TodaySummaryInput {
  monthMap: Map<string, dayType>;
  // Every room of the house. Without it nothing can be called empty, so the
  // summary leaves vacancy out rather than guess.
  rooms?: { id: string; name: string; active: boolean }[];
  todayKey: string; // yyyy-MM-dd
  cleaningItems: CleaningItem[];
  // Pending items that have no cleaner. The assignments live in the component,
  // so it counts them and passes the number in.
  unassignedRooms: number;
  extrasLeft: number;
  pendingReminders: number;
  overduePayments: number;
  // Booking requests nobody has answered, and booked ones not paid yet.
  unansweredRequests?: number;
  unpaidRequests?: number;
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

// How many nights the summary looks at: tonight, tomorrow and the night after.
// Past that a room is not last-minute any more, and the line would stop being
// one a phone can show whole.
export const VACANCY_NIGHTS = 3;

// The rooms nobody is in on a night (host, 2026-12-11: "Most important is the
// room still not booked"). An empty night is money lost for good the morning
// after, which is why it leads the To Do over the cleaning.
//
// Counted as booked: any stay on the night, held (reserved) ones included,
// because a hold is an unpaid stay and not a free room (CLAUDE.md), and Airbnb
// stays, which TiMag shows as bookings too. Left out as not for sale: a room the
// host closed for the night, an inactive room, and a night the whole house is
// closed. A night with no record has nobody booked on it, so every open room
// is empty then.
export const emptyRoomsOn = (
  monthMap: Map<string, dayType>,
  rooms: { id: string; name: string; active: boolean }[],
  nightKey: string,
): SummaryRoom[] => {
  const day = monthMap.get(nightKey);
  if (day?.isBlocked) return [];
  const closed = new Set((day?.blockedRooms ?? []).map((r) => r.id));
  const taken = new Set((day?.bookings ?? []).map((b) => b.room?.id).filter(Boolean));
  return rooms
    .filter((r) => r.active && !closed.has(r.id) && !taken.has(r.id))
    .map((r) => ({ id: r.id, name: r.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
};

// "King", "King and Queen", "King, Queen and Twin". Names, not a count: the host
// prices and lists a room, not a number of rooms. Past four the line would wrap
// on a phone, so it becomes a count.
const roomNames = (rooms: SummaryRoom[]) => {
  if (rooms.length > 4) return `${rooms.length} rooms`;
  const names = rooms.map((r) => r.name);
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};

const nightLabel = (todayKey: string, offset: number) =>
  offset === 0 ? "Tonight" : offset === 1 ? "Tomorrow" : format(addDays(parseISO(todayKey), offset), "EEEE");

// The To Do opens on what to DO, in order of what it costs to leave undone
// (host, 2026-12-11: "What is the actions for today"). An empty room tonight
// first: by tomorrow its night cannot be sold at any price. Then the nights
// after, then whatever lets today's guests walk into a clean room, then the
// texts and the money.
//
// Each line starts with what to do ("Sell", "Get", "Find", "Send", "Chase"), so
// the list reads as the day's jobs rather than as figures to work out.
export const getTodaySummary = ({
  monthMap,
  rooms: houseRooms = [],
  todayKey,
  cleaningItems,
  unassignedRooms,
  extrasLeft,
  pendingReminders,
  overduePayments,
  unansweredRequests = 0,
  unpaidRequests = 0,
}: TodaySummaryInput): SummaryLine[] => {
  const pending = cleaningItems.filter((it) => !it.isCompleted);
  const due = pending.filter((it) => it.mustCleanToday).length;
  const rooms = pending.length;
  const early = pending.filter((it) => it.mustCleanToday && it.nextCheckIn?.earlyCheckin).length;
  const late = pending.filter((it) => it.vacatedToday && it.booking.lateCheckout).length;

  // Only once the calendar has loaded: an empty map would call every room empty.
  const vacancy: NightVacancy[] =
    houseRooms.length > 0 && monthMap.size > 0
      ? Array.from({ length: VACANCY_NIGHTS }, (_, d) => {
          const nightKey = format(addDays(parseISO(todayKey), d), "yyyy-MM-dd");
          return { nightKey, rooms: emptyRoomsOn(monthMap, houseRooms, nightKey) };
        })
      : [];
  const [tonight, ...ahead] = vacancy;
  const anyEmpty = vacancy.some((v) => v.rooms.length > 0);

  const lines: SummaryLine[] = [];

  if (!anyEmpty && rooms === 0 && extrasLeft === 0 && pendingReminders === 0 && overduePayments === 0 && unansweredRequests === 0 && unpaidRequests === 0) {
    lines.push({
      text: vacancy.length ? "Every room is booked and nothing is left to do" : "All done for today",
      tab: null,
      headline: true,
      tone: "plain",
    });
    return lines;
  }

  // 1. Tonight.
  if (tonight)
    lines.push(
      tonight.rooms.length > 0
        ? {
            text: `Sell tonight: ${roomNames(tonight.rooms)} not booked yet`,
            tab: null,
            headline: true,
            tone: "urgent",
            vacancy: [tonight],
          }
        : { text: "Tonight: every room is booked", tab: null, headline: true, tone: "plain" },
    );

  // 2. The next two nights, each answered even when the answer is "all booked":
  // the host asked whether any room is still free then, and a missing night
  // would leave that unanswered.
  if (ahead.length > 0) {
    const open = ahead.filter((v) => v.rooms.length > 0);
    lines.push({
      text: ahead
        .map((v, i) => `${nightLabel(todayKey, i + 1)}: ${v.rooms.length ? `${roomNames(v.rooms)} not booked` : "all booked"}`)
        .join(" · "),
      tab: null,
      tone: open.length ? "warn" : "plain",
      ...(open.length ? { vacancy: open } : {}),
    });
  }

  // 3. A guest waiting for an answer, who may be asking somewhere else too.
  if (unansweredRequests > 0)
    lines.push({ text: `Answer ${plural(unansweredRequests, "booking request")}`, tab: "requests", tone: "warn" });

  // 4. Cleaning, in plain words. "Due before check-in" read as a deadline
  // nobody could place; "ready for today's arrivals" says why it matters.
  const cleaning: string[] = [];
  if (due > 0) cleaning.push(`Get ${plural(due, "room")} ready for today's arrivals`);
  if (rooms > due) cleaning.push(due > 0 ? `${rooms} to clean in all` : `Clean ${plural(rooms, "room")}, nobody arrives into ${rooms === 1 ? "it" : "them"} today`);
  let cleaningText = cleaning.join(", ");
  if (extrasLeft > 0)
    cleaningText = cleaningText ? `${cleaningText}, plus ${plural(extrasLeft, "extra job")}` : `Do ${plural(extrasLeft, "extra cleaning job")}`;
  if (cleaningText) {
    // Still the top line while the rooms list is loading, as it was before.
    const headline = lines.length === 0;
    lines.push({
      text: cleaningText,
      tab: "cleaning",
      ...(headline ? { headline: true } : {}),
      tone: due > 0 ? (headline ? "urgent" : "warn") : "plain",
    });
  }

  // 5. What changes how the cleaning is done.
  if (unassignedRooms > 0)
    lines.push({ text: `Find a cleaner for ${plural(unassignedRooms, "room")}`, tab: "cleaning", tone: "warn" });
  const order: string[] = [];
  if (early > 0) order.push(`${plural(early, "early check-in")}: clean ${early === 1 ? "that room" : "those rooms"} first`);
  if (late > 0) order.push(`${plural(late, "late checkout")}: clean ${late === 1 ? "that room" : "those rooms"} last`);
  if (order.length) lines.push({ text: order.join(" · "), tab: "cleaning", tone: "plain" });

  // 6. Texts and money.
  if (pendingReminders > 0)
    lines.push({ text: `Send ${plural(pendingReminders, "reminder")} for tomorrow`, tab: "reminders", tone: "plain" });
  if (unpaidRequests > 0)
    lines.push({ text: `Check payment for ${plural(unpaidRequests, "booked request")}`, tab: "requests", tone: "plain" });
  if (overduePayments > 0)
    lines.push({ text: `Chase ${plural(overduePayments, "overdue payment")}`, tab: "payments", tone: "warn" });

  return lines;
};
