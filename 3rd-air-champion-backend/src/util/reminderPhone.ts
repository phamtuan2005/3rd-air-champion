import crypto from "crypto";
import { format } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import parsePhoneNumber from "libphonenumber-js";
import Day from "../model/daySchema";
import { getReminderBookings, othersInRoomOn, reminderTaskId } from "../shared/generated/util/cleaningTasks";
import { buildStayChain, resolveTemplate, DEFAULT_TEMPLATE } from "../shared/generated/util/reminderMessage";
import { HOUSE_TIME_ZONE, addNights, keyOf } from "./houseNights";

// The guest reminders the host's own Android phone texts by itself, at 7 AM
// the day before each check-in (host, 2026-12-11: "Not evening but 7am 24 hrs
// prior to their checkin"), from its own number, with no texting service.
//
// The phone asks route/reminderPhoneRoute for the next reminder that is due;
// everything that decides WHAT is due lives here, and decides it by the
// HOUSE's clock. The phone may be in another time zone when the host travels,
// so its clock decides nothing: it can ask every half hour around the clock,
// and before 7 AM at the house it simply hears "nothing yet".
//
// Who gets one and what it says is TiMag's own rule, not a second copy:
// getReminderBookings (cleaningTasks) picks the guests and resolveTemplate
// (reminderMessage) writes the text, both copied in from the frontend by
// scripts/sync-cleaning-rule.js. The phone and the To Do's Send Reminder
// button therefore send the same text to the same people, and tick the same
// box (reminderTaskId), so TiMag shows "Sent by Phone".

/** The hour at the house from which tomorrow's reminders go out. */
export const SEND_FROM_HOUR = 7;
/**
 * And until which. A booking made late in the evening for tomorrow still gets
 * its reminder on the next ask before this; after it, nobody is texted in the
 * night — the host can still send it from the To Do by hand.
 */
export const SEND_UNTIL_HOUR = 21;

/** Who the phone signs as in the shared sent record. */
export const PHONE_SENDER = "Phone";

// The number in the one form every texting app takes: "+14085550101".
// TiMag stores US numbers in their national look, "(408) 555-0101", which an
// automation app may hand to Android as is; brackets and spaces are where a
// send quietly goes nowhere. A stored number already passed the guest
// schema's check, so a parse failure here is a record written some other way:
// pass it through untouched rather than drop the guest's reminder.
export const textablePhone = (stored: string): string => {
  const raw = String(stored ?? "").trim();
  try {
    const parsed = parsePhoneNumber(raw, raw.startsWith("+") ? undefined : "US");
    return parsed?.number ? String(parsed.number) : raw;
  } catch {
    return raw;
  }
};

// ── The key ─────────────────────────────────────────────────────────────────

// 32 random bytes: not guessable, so the rate limit in the route is about
// sparing the database, not about the odds.
export const newPhoneKey = () => `ttr_${crypto.randomBytes(32).toString("base64url")}`;
export const hashPhoneKey = (key: string) => crypto.createHash("sha256").update(key).digest("hex");
export const looksLikePhoneKey = (key: string) => /^ttr_[A-Za-z0-9_-]{43}$/.test(key);

// ── When ────────────────────────────────────────────────────────────────────

export interface HouseClock {
  today: string; // yyyy-MM-dd at the house
  tomorrow: string;
  hour: number; // 0–23 at the house
}

export const houseClock = (now = new Date()): HouseClock => {
  const today = formatInTimeZone(now, HOUSE_TIME_ZONE, "yyyy-MM-dd");
  return { today, tomorrow: addNights(today, 1), hour: Number(formatInTimeZone(now, HOUSE_TIME_ZONE, "H")) };
};

export const isSendingHour = (hour: number) => hour >= SEND_FROM_HOUR && hour < SEND_UNTIL_HOUR;

// ── Who ─────────────────────────────────────────────────────────────────────

/**
 * The reminders still to text for guests arriving `tomorrow`, in a stable
 * order. Of the To Do's list, the phone leaves out:
 *  - a held stay (`reserved`): unpaid, and the reminder carries the door code.
 *    The host decides whether that guest gets in; it stays on the To Do.
 *  - a stay with an AirBnB link in its description: the To Do sends those
 *    guests to the AirBnB thread rather than a text, so the phone does too.
 *  - a guest with no phone number: nothing to text.
 *  - a guest whose room has another stay booked on the same night
 *    (othersInRoomOn): one of the two is probably left over — a cancelled
 *    stay or a test booking — and the door code must not go to it. The host
 *    sorts it out and sends by hand; the To Do says why it was skipped.
 */
export const dueReminders = (monthMap: Map<string, any>, tomorrow: string, sentIds: Set<string>) =>
  getReminderBookings(monthMap, tomorrow)
    .filter((b: any) => !b.reserved && !b.description && String(b.guest?.phone ?? "").trim())
    .filter((b: any) => othersInRoomOn(monthMap, tomorrow, b).length === 0)
    .map((b: any) => ({ id: reminderTaskId(b.startDate, b.endDate, b.guest.id, b.room.id), booking: b }))
    .filter((r) => !sentIds.has(r.id))
    .sort((a, z) => (a.booking.room.name < z.booking.room.name ? -1 : a.booking.room.name > z.booking.room.name ? 1 : 0));

// ── What ────────────────────────────────────────────────────────────────────

export interface HouseForReminder {
  doorCode?: string;
  airbnbName?: string;
  airbnbAddress?: string;
  houseRules?: string;
  reminderTemplate?: string;
  reminderTemplateKnowsRules?: boolean;
}

/** The text, word for word as the To Do's Send Reminder button writes it. */
export const reminderMessage = (house: HouseForReminder, booking: any, monthMap: Map<string, any>, tomorrow: string) => {
  const template = house.reminderTemplate?.trim() ? house.reminderTemplate : DEFAULT_TEMPLATE;
  // The default always knows of {{houseRules}}: it carries the placeholder.
  const knowsRules = !house.reminderTemplate?.trim() || !!house.reminderTemplateKnowsRules;
  // The button formats TOMORROW in the host's browser as "MMMM do"; the date
  // is read from its key here so the server's own zone cannot move it.
  const startDate = format(new Date(`${tomorrow}T00:00:00`), "MMMM do");
  return resolveTemplate(
    template!,
    buildStayChain(booking, monthMap),
    startDate,
    house.doorCode ?? "",
    house.airbnbName ?? "",
    house.airbnbAddress ?? "",
    house.houseRules ?? "",
    knowsRules,
  );
};

// ── The nights, in the shape TiMag's rules read ─────────────────────────────

// A month past tomorrow, so a stay that rolls across rooms is followed to its
// end, as buildStayChain does in the browser.
const CHAIN_NIGHTS = 31;

/**
 * Tomorrow's nights and the month after, keyed yyyy-MM-dd, with bookings as
 * TiMag receives them: dates as yyyy-MM-dd (the API's Date scalar sends the
 * UTC day), rooms and guests with their ids as strings.
 */
export const loadReminderNights = async (calendarId: any, tomorrow: string) => {
  const days = await Day.find({
    calendar: calendarId,
    date: { $gte: new Date(`${tomorrow}T00:00:00Z`), $lt: new Date(`${addNights(tomorrow, CHAIN_NIGHTS)}T00:00:00Z`) },
  })
    .populate("bookings.guest", "name alias phone")
    .populate("bookings.room", "name roomCode")
    .lean();
  const monthMap = new Map<string, any>();
  for (const day of days as any[]) {
    const key = keyOf(day.date);
    monthMap.set(key, {
      date: key,
      isBlocked: day.isBlocked,
      blockedRooms: [],
      bookings: (day.bookings ?? []).map((b: any) => ({
        ...b,
        id: String(b._id),
        startDate: b.startDate ? keyOf(b.startDate) : "",
        endDate: b.endDate ? keyOf(b.endDate) : "",
        room: b.room ? { id: String(b.room._id), name: b.room.name ?? "", roomCode: b.room.roomCode ?? "" } : null,
        guest: b.guest
          ? { id: String(b.guest._id), name: b.guest.name ?? "", alias: b.guest.alias ?? "", phone: b.guest.phone ?? "" }
          : null,
      })),
    });
  }
  return monthMap;
};
