// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/cleaningTasks.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { addDays, format, startOfToday, startOfWeek } from "date-fns";
import { dayType } from "./types/dayType";
import { bookingType } from "./types/bookingType";
import { lateCheckoutTime } from "./lateCheckout";
import { compareEarlyCheckin } from "./earlyCheckin";

// How far back a vacated-but-never-cleaned room stays on the list.
export const CLEANING_LOOKBACK_DAYS = 14;

export interface CleaningItem {
  booking: bookingType; // the stay whose checkout dirtied the room
  checkoutKey: string; // last night of that stay (yyyy-MM-dd)
  // Scenario A: guest checks out this morning (turnover day).
  // Scenario B (false): room has sat empty since an earlier checkout.
  vacatedToday: boolean;
  isCompleted: boolean;
  completedDate: string | null;
  nextCheckIn: bookingType | null;
  nextCheckInDate: string | null;
  // Next guest arrives today — cleaning cannot be deferred.
  mustCleanToday: boolean;
}

export type CompletedTasks = Record<string, { completed: boolean; date: string | null }>;

export const getCompletedTasks = (): CompletedTasks =>
  JSON.parse(localStorage.getItem("completedTasks") || "{}");

export const cleaningTaskId = (endDate: string, roomId: string) => `clean-${endDate}-${roomId}`;

// ── Guest reminders ─────────────────────────────────────────────────────────
// Direct guests arriving TOMORROW, who each need a reminder text. Exported so
// the To Do tab and the nav badge select the same bookings and mark them done
// the same way — they were counting different things before.
export const reminderTaskId = (
  startDate: string,
  endDate: string,
  guestId: string,
  roomId: string,
) => `${startDate}-${endDate}-${guestId}-${roomId}`;

export const getReminderBookings = (monthMap: Map<string, dayType>, tomorrowKey: string) => {
  const day = monthMap.get(tomorrowKey);
  if (!day || day.date.toString().split("T")[0] !== tomorrowKey) return [];
  return day.bookings.filter(
    (b) => b.room != null && b.guest?.name !== "AirBnB" && b.startDate === tomorrowKey,
  );
};

// The other stays booked into this booking's room on the same night.
//
// Normally none. More than one means the room is double-booked or, more often,
// that a stay was left behind on the calendar: a cancelled booking kept beside
// its replacement, or a test booking (the intern's "Mos", Dec 11 2026, sat in
// Cute under an AirBnB stay for months). The calendar draws one bar per room
// per night, so the second is hidden there. The reminder carries the door code,
// so the phone that texts reminders by itself skips any guest who shares the
// room that night, and the To Do says why (host, 2026-12-11).
export const othersInRoomOn = (
  monthMap: Map<string, dayType>,
  nightKey: string,
  booking: bookingType,
): bookingType[] =>
  (monthMap.get(nightKey)?.bookings ?? []).filter(
    (o) => o !== booking && o.room?.id != null && o.room.id === booking.room?.id && !(o.id && o.id === booking.id),
  );

// Of those, the ones still to send — what a badge should actually show.
export const countPendingReminders = (
  monthMap: Map<string, dayType>,
  tomorrowKey: string,
  completed: CompletedTasks,
) =>
  getReminderBookings(monthMap, tomorrowKey).filter(
    (b) => !completed[reminderTaskId(b.startDate, b.endDate, b.guest.id, b.room!.id)]?.completed,
  ).length;

const dateKey = (d: Date) => d.toISOString().split("T")[0];

// Every room that currently needs cleaning. A room is dirty when its most recent
// stay (within the lookback window) has checked out, no guest occupies it tonight,
// and the cleaning task hasn't been completed. Today's checkouts are always listed
// (completed ones shown struck-through by the UI); older vacated rooms hide once
// their cleaning is marked done.
export const getCleaningItems = (
  monthMap: Map<string, dayType>,
  completed: CompletedTasks,
): CleaningItem[] => {
  const today = startOfToday();
  const todayKey = dateKey(today);
  const yesterdayKey = dateKey(addDays(today, -1));

  // Most recent checkout per room within the lookback window. Reserved (R) holds
  // ARE included: a reserved booking occupies the room (pending payment), so when
  // it checks out the room still needs cleaning. If a hold later lapses it's
  // unbooked and drops out of monthMap, so the cleaning self-corrects. daysAgo =
  // how many days back the stay's last night was (1 = last night = this morning).
  const latestCheckout = new Map<string, { booking: bookingType; checkoutKey: string; daysAgo: number }>();
  for (let i = 1; i <= CLEANING_LOOKBACK_DAYS; i++) {
    const key = dateKey(addDays(today, -i));
    const day = monthMap.get(key);
    if (!day) continue;
    for (const b of day.bookings) {
      if (!b.room) continue;
      if (b.endDate.split("T")[0] !== key) continue; // last night of the stay
      if (!latestCheckout.has(b.room.id))
        latestCheckout.set(b.room.id, { booking: b, checkoutKey: key, daysAgo: i });
    }
  }

  const items: CleaningItem[] = [];
  latestCheckout.forEach(({ booking, checkoutKey, daysAgo }, roomId) => {
    // Skip only rooms re-occupied on a PREVIOUS night after the checkout — a guest
    // already slept there, so this cleaning cycle is moot. A guest arriving TODAY
    // does NOT skip: the room still needs cleaning before they check in.
    // Reserved bookings DO count as occupancy here (unlike the checkout scan above):
    // the hold bar flags unpaid CURRENT guests amber, and ignoring them listed
    // occupied rooms as "empty since checkout".
    for (let j = 1; j < daysAgo; j++) {
      const key = dateKey(addDays(today, -j));
      if (monthMap.get(key)?.bookings.some((b) => b.room?.id === roomId)) return;
    }

    const task = completed[cleaningTaskId(booking.endDate, roomId)];
    const isCompleted = !!task?.completed;
    const vacatedToday = checkoutKey === yesterdayKey;
    // Older vacated rooms disappear once cleaned; today's stay visible (struck through).
    if (isCompleted && !vacatedToday) return;

    // Find the next check-in for this room within 30 days.
    let nextCheckIn: bookingType | null = null;
    let nextCheckInDate: string | null = null;
    for (let i = 0; i <= 30; i++) {
      const key = dateKey(addDays(today, i));
      const day = monthMap.get(key);
      const found = day?.bookings.find(
        (b) => b.startDate.split("T")[0] === key && b.room?.id === roomId,
      );
      if (found) {
        nextCheckIn = found;
        nextCheckInDate = key;
        break;
      }
    }

    items.push({
      booking,
      checkoutKey,
      vacatedToday,
      isCompleted,
      completedDate: task?.date ?? null,
      nextCheckIn,
      nextCheckInDate,
      mustCleanToday: nextCheckInDate === todayKey,
    });
  });

  // Urgency order: earliest next check-in first (no check-in last); early
  // check-in requests float up, late checkouts sink within the same day.
  //
  // A room whose guest leaves LATE this morning goes below everything else,
  // whatever its next arrival. It is not free to clean until they leave, so the
  // cleaner does every other room first. Sinking it only among same-day
  // arrivals put Cozy (late checkout, arriving today) above King (arriving
  // Monday), and the order told the cleaner to start on an occupied room
  // (host, 2026-12-05).
  return items.sort((a, b) => {
    const waits = (it: CleaningItem) => (it.vacatedToday && it.booking.lateCheckout ? 1 : 0);
    if (waits(a) !== waits(b)) return waits(a) - waits(b);
    // Two late rooms: the guest who leaves first is cleaned first. A time
    // nobody wrote down goes after the known ones -- it could be any hour.
    if (waits(a) && waits(b)) {
      const at = (it: CleaningItem) => lateCheckoutTime(it.booking)?.minutes ?? 24 * 60;
      if (at(a) !== at(b)) return at(a) - at(b);
    }
    const keyOf = (it: CleaningItem) => it.nextCheckInDate ?? "9999-99-99";
    if (keyOf(a) !== keyOf(b)) return keyOf(a) < keyOf(b) ? -1 : 1;
    const prio = (it: CleaningItem) =>
      it.nextCheckIn?.earlyCheckin ? 0 : it.booking.lateCheckout ? 2 : 1;
    if (prio(a) !== prio(b)) return prio(a) - prio(b);
    // Two early arrivals the same day: the one due first is ready first
    // (util/earlyCheckin), so the cleaner never finishes the 3pm room while
    // the noon guest waits at the door.
    return prio(a) === 0 ? compareEarlyCheckin(a.nextCheckIn?.earlyCheckinAt, b.nextCheckIn?.earlyCheckinAt) : 0;
  });
};

export interface ForecastEntry {
  checkoutBooking: bookingType; // stay vacating that morning (or, for probable
  // entries, the arriving stay — it carries the room identity)
  sameDayCheckIn: bookingType | null; // confirmed turnover — hard deadline
  // Odds the cleaning happens: 1 when the checkout is confirmed, else the
  // room's trailing occupancy.
  rebookOdds: number;
  // True when no booking exists yet but the cleaning is expected anyway: the
  // night before a confirmed check-in is empty, and at high occupancy that
  // night almost surely sells last-minute. The gap-filler must leave on the
  // check-in morning, dirtying the room again right before the arrival.
  probable?: boolean;
}

export const OCCUPANCY_WINDOW_DAYS = 60;

// Measured odds that a sellable night ends up occupied, per room, over the
// trailing window — the data-driven estimate of last-minute demand. Blocked
// nights are excluded from the denominator; a missing Day doc means the night
// sat empty. Reserved (amber) stays count as occupied ([[project-reserved-not-vacancy]]).
export const getRoomOccupancyOdds = (
  monthMap: Map<string, dayType>,
  windowDays = OCCUPANCY_WINDOW_DAYS,
): Map<string, number> => {
  const today = startOfToday();
  const roomIds = new Set<string>();
  for (let i = 1; i <= windowDays; i++) {
    const day = monthMap.get(dateKey(addDays(today, -i)));
    if (!day) continue;
    day.bookings.forEach((b) => b.room && roomIds.add(b.room.id));
    day.blockedRooms?.forEach((r) => roomIds.add(r.id));
  }

  const odds = new Map<string, number>();
  roomIds.forEach((roomId) => {
    let booked = 0;
    let sellable = 0;
    for (let i = 1; i <= windowDays; i++) {
      const day = monthMap.get(dateKey(addDays(today, -i)));
      if (day?.isBlocked || day?.blockedRooms?.some((r) => r.id === roomId)) continue;
      sellable++;
      if (day?.bookings.some((b) => b.room?.id === roomId)) booked++;
    }
    if (sellable > 0) odds.set(roomId, booked / sellable);
  });
  return odds;
};

// The headcount a room is LIKELY to need, when no booking says. Same trailing
// window as getRoomOccupancyOdds above, and deliberately so: the odds the room
// sells and the size of the party that turns up are two halves of the same
// question, and answering them over different periods would let the Plan tab
// say a room probably sells but describe a party from a season that has passed.
//
// ONE VOTE PER STAY, counted on the night it STARTS. A stay is written onto
// every night it covers, so counting rows would weight a five-night booking of
// two people five times over a one-night booking of three, and the estimate
// would describe length of stay as much as party size.
//
// That room's own history only. A house-wide blend was considered and left out:
// the rooms differ in exactly the way this measures -- Cozy takes one guest and
// King sleeps three -- so borrowing the house's average is borrowing the wrong
// room's answer.
//
// A room with no stays in the window gets NO entry, and the caller shows
// nothing. An estimate from an empty sample is a guess wearing a percentage.
export interface PartySizeOdds {
  guests: number; // the headcount that came up most often
  p: number;      // its share of that room's stays, 0-1
  stays: number;  // how many stays that share is based on
}

export const getRoomPartySizeOdds = (
  monthMap: Map<string, dayType>,
  windowDays = OCCUPANCY_WINDOW_DAYS,
): Map<string, PartySizeOdds> => {
  const today = startOfToday();
  // roomId -> headcount -> how many stays began at that headcount
  const counts = new Map<string, Map<number, number>>();

  for (let i = 1; i <= windowDays; i++) {
    const key = dateKey(addDays(today, -i));
    const day = monthMap.get(key);
    if (!day) continue;
    day.bookings.forEach((b) => {
      if (!b.room) return;
      // The start night is the one vote. Everything else is the same stay.
      if (b.startDate.split("T")[0] !== key) return;
      const guests = b.numberOfGuests || 1;
      const byGuests = counts.get(b.room.id) ?? new Map<number, number>();
      byGuests.set(guests, (byGuests.get(guests) ?? 0) + 1);
      counts.set(b.room.id, byGuests);
    });
  }

  const odds = new Map<string, PartySizeOdds>();
  counts.forEach((byGuests, roomId) => {
    let stays = 0;
    byGuests.forEach((n) => (stays += n));
    if (stays === 0) return;

    let best = 0;
    let bestN = 0;
    byGuests.forEach((n, guests) => {
      // Ties go to the LARGER party. The cost is asymmetric: a spare towel is
      // nothing, a missing bed is a guest standing in a room at 11pm.
      if (n > bestN || (n === bestN && guests > best)) {
        best = guests;
        bestN = n;
      }
    });
    odds.set(roomId, { guests: best, p: bestN / stays, stays });
  });
  return odds;
};

export interface CleaningForecastDay {
  morningKey: string; // yyyy-MM-dd of the cleaning morning
  entries: ForecastEntry[];
}

// How far ahead to look for the confirmed check-in that bounds an in-service
// gap — a room with a booking on the horizon is between guests, not retired.
const GAP_ARRIVAL_SCAN_DAYS = 60;

// Cleaning workload for the next `horizon` mornings, starting tomorrow.
//
// Two sources feed each morning:
//  1. Confirmed checkouts — a stay's last night was yesterday (odds = 1, or the
//     room's rebooking odds if nothing has re-booked it yet).
//  2. Probable gap turnovers — a room sitting empty & sellable last night, still
//     inside an in-service gap (a confirmed check-in lies ahead). At the room's
//     occupancy rate that empty night sells last-minute and the guest checks out
//     THIS morning. This is modelled for EVERY interior night of the gap, not
//     just the one before the arrival: after a checkout the very next night is
//     the highest-demand one to re-sell, so its morning-after needs cleaning too
//     (e.g. a Sunday-night sale leaving Monday, well before Tuesday's arrival).
// THE definition of "this room turned over on this morning": a stay whose LAST
// night was the night before, so the guest left and the room needs cleaning.
// Reserved (R) holds count — they occupy the room, so their checkout is real.
//
// Exported because more than one screen needs the same answer: the Plan tab
// forecasts from it, and the Hours tab uses it to decide which rooms may
// honestly be recorded as cleaned. Kept in one place so the two cannot drift.
export const getCheckoutsOn = (monthMap: Map<string, dayType>, morningKey: string) => {
  const lastNightKey = dateKey(addDays(new Date(morningKey + "T00:00:00"), -1));
  const lastNight = monthMap.get(lastNightKey);
  if (!lastNight) return [];
  return lastNight.bookings.filter(
    (b) => b.room && b.endDate.split("T")[0] === lastNightKey,
  );
};

// A cleaning is STALE when the room was occupied the night before and that stay
// is NOT ending — a continuing multi-night stay absorbed the turnover, so no
// clean is due even though an assignment exists. Self-heals: cancel the booking
// and the assignment counts again.
//
// Exported because two screens must agree on it: the Plan tab hides stale rows,
// and the calendar's day sheet lists what actually needs doing. (The number on
// Clean goes by cleaningsNeedingHours, the Hours tab's own list.) Kept in one place so they cannot drift.
export const isStaleCleaning = (
  monthMap: Map<string, dayType>,
  roomId: string,
  morningKey: string,
) => {
  const prevNight = dateKey(addDays(new Date(morningKey + "T00:00:00"), -1));
  // EVERY stay in the room that night, not the first one found: a cancelled
  // AirBnB stay is kept beside the live one ([[project-duplicate-night-bookings]]),
  // and when the kept copy ran on past the night it hid the checkout — so the
  // reaper deleted Cute and King's real clean every time Clean opened, while
  // the list beside it (getCheckoutsOn) still asked for them (2026-10-11). Any
  // stay ending that night is a checkout, the same question getCheckoutsOn asks.
  const inRoom = monthMap.get(prevNight)?.bookings.filter((b) => b.room?.id === roomId) ?? [];
  return inRoom.length > 0 && !inRoom.some((b) => b.endDate.split("T")[0] === prevNight);
};

// Cleanings that have happened and still need their hours entered.
//
// The ONE rule for "needs hours": Clean → Hours lists these, and the number on
// Clean counts them. Each used to carry its own copy, and the badge's was the
// looser of the two. On 2027-01-01 Clean showed a 1 that no amount of recording
// could clear, over an Hours tab that said "Nothing to record yet".
//
// Three things are not waiting, though their row has no hours:
//  - A cleaner-day that already has its total. The day's hours sit on ONE of
//    its rooms, so a room assigned after they were saved arrives with none, and
//    must not bring the day back. When it did, the day showed as pending AND
//    recorded, and saving the pending card left the old total in place and
//    inflated the day's pay.
//  - A room nobody checked out of that morning: a longer stay absorbed the
//    turnover, the booking went away, or the auto-planner drafted a probable
//    last-minute sale that never came. Asking for hours there is how invented
//    pay gets entered. Left out of the list, and back on its own if the booking
//    shows up later. getCheckoutsOn answers all three.
//  - A morning still to come.
export const cleaningsNeedingHours = <
  T extends {
    date: string;
    hours: number | null;
    room: { id: string } | null;
    cleaner: { id: string } | null;
  },
>(
  assignments: T[],
  monthMap: Map<string, dayType>,
  todayKey: string,
): T[] => {
  const recordedDays = new Set(
    assignments
      .filter((a) => a.hours != null && a.hours > 0 && a.cleaner)
      .map((a) => `${a.cleaner!.id}|${a.date}`),
  );
  return assignments.filter(
    (a) =>
      a.date <= todayKey &&
      a.hours == null &&
      a.cleaner &&
      a.room &&
      !recordedDays.has(`${a.cleaner.id}|${a.date}`) &&
      getCheckoutsOn(monthMap, a.date).some((b) => b.room.id === a.room!.id),
  );
};

// How many totals that leaves to enter. A cleaner reports one figure a day
// however many rooms they did, so this counts cleaner-days and not rooms.
export const countDaysNeedingHours = (
  ...args: Parameters<typeof cleaningsNeedingHours>
): number =>
  new Set(cleaningsNeedingHours(...args).map((a) => `${a.cleaner!.id}|${a.date}`)).size;

// The first day Clean → Hours reads: the start of this month, or this week's
// Sunday when the week began in the month before. Shared so the badge looks
// over the same days, or on the 1st it forgets a cleaning from the 31st that
// the tab still lists.
export const hoursWindowStart = (today: Date): string => {
  const sunday = format(startOfWeek(today, { weekStartsOn: 0 }), "yyyy-MM-dd");
  const firstOfMonth = `${format(today, "yyyy-MM")}-01`;
  return sunday < firstOfMonth ? sunday : firstOfMonth;
};

// Precomputed inputs, so a caller looping over many mornings pays for the
// trailing-occupancy scan once instead of per day.
interface ForecastContext {
  occupancyOdds?: Map<string, number>;
  roomIds?: Set<string>;
  // Today AT THE HOUSE, yyyy-MM-dd. A browser in TiMag knows it (its clock is
  // the host's), the server does not: EC2 runs on UTC, so from 4pm Pacific it
  // thought tomorrow was already today, read tomorrow's unsold rooms as a
  // FACT ("empty last night") and dropped them from TiWork while TiMag's Plan
  // still listed them (host, 2026-12-20). The backend passes houseToday().
  todayKey?: string;
}

// Every room ONE morning turns over: confirmed checkouts plus probable gap
// turnovers, in that order.
//
// THE answer to "what needs cleaning on this morning?" — exported because every
// cleaning surface has to give the same one. The Plan tab loops it over its
// horizon; the booking list's Cleaning tab calls it for the selected date. They
// used to each re-derive checkouts inline, so the Cleaning tab listed only
// confirmed checkouts while Plan also showed gap turnovers, and the two screens
// disagreed about the same morning.
// A room turns over ONCE a morning, and when the data holds two stays for it
// the LIVE one is the most recently booked.
//
// This is not a hypothetical. A guest cancels an AirBnB stay, another books the
// same night, and the cancelled booking stays in the day's record — the house
// keeps it deliberately. Both then end the same night, and the Plan tab showed
// Cozy twice under one cleaner with a count of "6 rooms" in a five-room house.
//
// Recency by `bookedOn`, which is stamped on direct and synced bookings alike.
// Where it ties — a cancel and a rebook on the same day, which is the common
// case — the later entry in the array wins, because a booking is pushed onto
// the night when it is made.
//
// Deduping is not hiding the overlap: the room needs exactly one clean, and a
// second chip could only ever mean a cleaner sent to do it twice. The two
// bookings remain in the data and remain visible where bookings are shown.
const mostRecentPerRoom = (bookings: bookingType[]): bookingType[] => {
  const live = new Map<string, bookingType>();
  bookings.forEach((b) => {
    if (!b.room) return;
    const held = live.get(b.room.id);
    // >= so a later array position wins a tie, including when both are "".
    if (!held || (b.bookedOn ?? "") >= (held.bookedOn ?? "")) live.set(b.room.id, b);
  });
  return [...live.values()];
};

export const getCleaningEntriesFor = (
  monthMap: Map<string, dayType>,
  morningKey: string,
  ctx: ForecastContext = {},
): ForecastEntry[] => {
  const occupancyOdds = ctx.occupancyOdds ?? getRoomOccupancyOdds(monthMap);
  // Every room the map has ever seen — the candidate pool for gap turnovers.
  const roomIds =
    ctx.roomIds ??
    (() => {
      const ids = new Set<string>();
      monthMap.forEach((day) => day.bookings.forEach((b) => b.room && ids.add(b.room.id)));
      return ids;
    })();

  const morning = new Date(morningKey + "T00:00:00");
  const lastNightKey = dateKey(addDays(morning, -1));

  // Reserved (amber) stays DO occupy a room ([[project-reserved-not-vacancy]]).
  const isOccupied = (roomId: string, nightKey: string) =>
    monthMap.get(nightKey)?.bookings.some((b) => b.room?.id === roomId) ?? false;
  const isBlockedNight = (roomId: string, nightKey: string) => {
    const day = monthMap.get(nightKey);
    return !!(day?.isBlocked || day?.blockedRooms?.some((r) => r.id === roomId));
  };
  // Next arrival for a room on/after this morning — its presence means the
  // room is still in service, bounding the gap. A soft hold counts exactly as a
  // booking: the cleaning schedule treats a held stay as an established one
  // (host, 2026-10-11). It used to skip held arrivals here, so the empty nights
  // before a held guest had no clean planned.
  const nextArrival = (roomId: string) => {
    for (let j = 0; j <= GAP_ARRIVAL_SCAN_DAYS; j++) {
      const key = dateKey(addDays(morning, j));
      const found = monthMap
        .get(key)
        ?.bookings.find(
          (b) => b.room?.id === roomId && b.startDate.split("T")[0] === key,
        );
      if (found) return { arriving: found, key };
    }
    return null;
  };

  const entries: ForecastEntry[] = [];
  const covered = new Set<string>(); // rooms already given an entry this morning

  // 1. Checkouts this morning. A missing prior-night Day doc just means nobody
  //    stayed — skip the checkout scan, but the gap loop below still runs.
  //    Reserved (R) holds count: they occupy the room, so their checkout still
  //    needs cleaning (a lapsed hold is unbooked and drops out on its own).
  for (const b of mostRecentPerRoom(getCheckoutsOn(monthMap, morningKey))) {
    const sameDayCheckIn =
      monthMap
        .get(morningKey)
        ?.bookings.find(
          (n) => n.room?.id === b.room.id && n.startDate.split("T")[0] === morningKey,
        ) ?? null;
    entries.push({
      checkoutBooking: b,
      sameDayCheckIn,
      rebookOdds: sameDayCheckIn ? 1 : occupancyOdds.get(b.room.id) ?? 1,
    });
    covered.add(b.room.id);
  }

  // 2. Probable gap turnovers — every empty, sellable night inside a bounded
  //    in-service gap likely sold last-minute and checks out this morning.
  //    FUTURE mornings only: for today and any past morning, last night has
  //    already happened, so an empty night is a fact and not a guess.
  //    Forecasting a probable clean there would put phantom rooms in the lists
  //    that have to be exact — the ones you work from when re-arranging a
  //    cleaner at short notice, or when reviewing what actually got done.
  if (morningKey > (ctx.todayKey ?? dateKey(startOfToday()))) {
    for (const roomId of roomIds) {
      if (covered.has(roomId)) continue;
      if (isOccupied(roomId, lastNightKey)) continue; // slept in → not a turnover
      if (isBlockedNight(roomId, lastNightKey)) continue; // couldn't sell that night
      const next = nextArrival(roomId);
      if (!next) continue; // open-ended vacancy → not a gap, don't forecast
      entries.push({
        checkoutBooking: next.arriving, // carries the room identity for the chip
        sameDayCheckIn: next.key === morningKey ? next.arriving : null,
        rebookOdds: occupancyOdds.get(roomId) ?? 1,
        probable: true,
      });
      covered.add(roomId);
    }
  }

  return entries;
};

// A probable entry has no departing stay to key its "done" flag off, so it gets
// its own id namespace. Confirmed entries keep the original checkout-based id,
// which is what already sits in localStorage — completions must survive this.
export const cleaningEntryTaskId = (entry: ForecastEntry, morningKey: string) =>
  entry.probable
    ? `clean-probable-${morningKey}-${entry.checkoutBooking.room.id}`
    : cleaningTaskId(entry.checkoutBooking.endDate, entry.checkoutBooking.room.id);

// Mornings ahead of today the Plan tab forecasts. The window is today PLUS this
// many, so 8 shows 9 days. Cindy plans a week at a time and needs to see past
// the end of next week while she is still arranging it — at 7 the far edge kept
// falling off the list on the day she was booking it.
export const CLEANING_FORECAST_DAYS = 8;

// The furthest the Plan window can be pushed, by hand or on its own. It was
// 30, and the first sold-out night three weeks out pulled the whole tab out to
// meet it: every morning in between drafted with probable entries, a screen
// of guesswork Anh-Tuan called overwhelming. Two weeks is as far as cleaners
// are actually arranged.
export const PLAN_DAYS_MAX = 14;

// Every room the house can sell has a stay on it that night. Blocked rooms are
// out of the count on both sides: a night with four rooms sold and the fifth
// blocked is a full house, and a night with every room blocked is not one.
// Reserved (amber) stays count as sold ([[project-reserved-not-vacancy]]).
export const isNightFullyBooked = (
  monthMap: Map<string, dayType>,
  rooms: { id: string; active: boolean }[],
  nightKey: string,
): boolean => {
  const day = monthMap.get(nightKey);
  if (!day || day.isBlocked) return false;
  const sellable = rooms.filter(
    (r) => r.active && !day.blockedRooms?.some((b) => b.id === r.id),
  );
  if (sellable.length === 0) return false;
  return sellable.every((r) => day.bookings.some((b) => b.room?.id === r.id));
};

// How far past the host's own window the Plan has to reach on its own.
//
// The window was a fixed stretch, and the nights just past it were the ones
// already sold out — every room turning over on a morning nobody had planned
// yet, because the tab did not show it. A full house is the morning that most
// needs its cleaners arranged in advance, so the window stretches to cover it.
//
// Scans nights `from`..`to` days ahead (inclusive) and returns the furthest
// fully booked one, or null when none is. The FURTHEST, not the first run: a
// sold-out Saturday with a half-empty Thursday before it still has to be on
// the plan, and the days in between come along with it.
export const getFullyBookedReach = (
  monthMap: Map<string, dayType>,
  rooms: { id: string; active: boolean }[],
  from: number,
  to: number = PLAN_DAYS_MAX,
): number | null => {
  const today = startOfToday();
  let reach: number | null = null;
  for (let d = Math.max(0, from); d <= to; d++) {
    if (isNightFullyBooked(monthMap, rooms, dateKey(addDays(today, d)))) reach = d;
  }
  return reach;
};

export const getCleaningForecast = (
  monthMap: Map<string, dayType>,
  horizon = CLEANING_FORECAST_DAYS,
): CleaningForecastDay[] => {
  const today = startOfToday();
  const occupancyOdds = getRoomOccupancyOdds(monthMap);
  const roomIds = new Set<string>();
  monthMap.forEach((day) => day.bookings.forEach((b) => b.room && roomIds.add(b.room.id)));

  const out: CleaningForecastDay[] = [];
  // Starts at TODAY (d = 0), not tomorrow. A cleaning that has to be re-arranged
  // is almost always today's — if today has no row there is nothing to reassign.
  // Future days are unaffected: today is an extra row, not a replacement.
  for (let d = 0; d <= horizon; d++) {
    const morningKey = dateKey(addDays(today, d));
    const entries = getCleaningEntriesFor(monthMap, morningKey, { occupancyOdds, roomIds });
    if (entries.length) out.push({ morningKey, entries });
  }
  return out;
};

// min = dirty rooms that must be cleaned before today's check-ins;
// max = every room currently needing cleaning.
export const getCleaningCounts = (items: CleaningItem[]) => {
  const pending = items.filter((it) => !it.isCompleted);
  return {
    min: pending.filter((it) => it.mustCleanToday).length,
    max: pending.length,
  };
};

// ── What a cleaner sets the room up for ──────────────────────────────────────

// How far ahead an arrival still describes THIS morning's clean. A room cleaned
// today for a guest arriving tomorrow is one job; a room cleaned today for a
// guest arriving in eight days is not — that night gets its own cleaning
// morning nearer the time, because the forecast fills every empty sellable
// night in a gap.
//
// It was 30 days once, and it mislabelled the Plan tab: King showed "(3, sofa)"
// on a Sunday with nothing booked, because a party of three was arriving the
// following week. A cleaner reads that as three people coming that day.
export const ARRIVAL_LOOKAHEAD_NIGHTS = 2;

// Above this the night is more likely than not to sell, so whoever sleeps there
// next is a stranger — not the guest booked for a later night.
export const LIKELY_TO_SELL = 0.5;

export type HeadcountSource = "arrival" | "estimate" | "none";

// THE choice, in one place, because TiMag and TiWork have to answer it the same
// way for the same morning. TiMag draws it as "(2)" or "(~2)"; TiWork spells it
// out in words; the DECISION is this function, and neither app keeps a copy.
//
// They did keep copies, differing only in the lookahead — 2 nights in TiMag, 30
// on the server — and on most mornings they agreed anyway. Agreeing by luck is
// the worst way for two screens to agree: nothing looks wrong until the one
// morning it matters, and then only to whoever is holding the phone.
//
// In order:
//   · somebody checks in that very day — a fact, and it wins;
//   · else the room will probably sell, so the next occupant is a walk-in: show
//     what this room usually takes, or nothing if it has no history to say so;
//   · else the night likely stays empty, so a booking within the lookahead
//     really is the next occupant;
//   · else fall back to what the room usually takes.
export const chooseHeadcount = ({
  hasSameDayArrival,
  sellOdds,
  hasNearArrival,
  hasEstimate,
}: {
  hasSameDayArrival: boolean;
  sellOdds: number;
  hasNearArrival: boolean; // a booked arrival within ARRIVAL_LOOKAHEAD_NIGHTS
  hasEstimate: boolean; // this room has enough history to guess a party size
}): HeadcountSource => {
  if (hasSameDayArrival) return "arrival";
  if (sellOdds >= LIKELY_TO_SELL) return hasEstimate ? "estimate" : "none";
  if (hasNearArrival) return "arrival";
  return hasEstimate ? "estimate" : "none";
};
