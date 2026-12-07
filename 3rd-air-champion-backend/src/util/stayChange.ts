import { addDays, format, isValid, parseISO } from "date-fns";
import Calendar from "../model/calendarSchema";
import { dayResolvers } from "../graphql/resolvers/day";

// A guest asking TiBook to move or cancel a stay (model/stayChangeRequestSchema).
// The checks here are pure so the tests can pin them without a server; the one
// that reads the calendar is findGuestStay, at the bottom.

export type StayChangeKind = "reschedule" | "cancel";

export interface StayChangeInput {
  kind: StayChangeKind;
  stayDate: string;
  room: string;
  duration: number;
  newDate: string;
  newDuration: number;
  note: string;
}

// Long enough for "we land at 1am, can we keep the room from the night
// before?", short enough that the chat bubble it becomes stays readable.
export const NOTE_MAX = 500;
// A month and a bit. A longer stay is a conversation with the host, not a form.
export const NEW_NIGHTS_MAX = 45;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (s: unknown): s is string => typeof s === "string" && DAY.test(s) && isValid(parseISO(s));
const nightsOk = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= max;

/** yyyy-MM-dd of the morning the guest leaves. */
export const checkOutOf = (firstNight: string, nights: number): string =>
  format(addDays(parseISO(firstNight), nights), "yyyy-MM-dd");

/**
 * Reads a request off the wire. `today` is yyyy-MM-dd; passed in so the tests
 * do not depend on the day they run.
 */
export const readStayChange = (
  body: any,
  today: string
): { ok: true; value: StayChangeInput } | { ok: false; error: string } => {
  const kind = body?.kind;
  if (kind !== "reschedule" && kind !== "cancel") return { ok: false, error: "kind must be 'reschedule' or 'cancel'" };

  const stayDate = String(body?.stayDate ?? "").slice(0, 10);
  const duration = Number(body?.duration);
  const room = String(body?.room ?? "");
  if (!isDay(stayDate) || !nightsOk(duration, 365) || !room) return { ok: false, error: "Which stay is this about?" };
  // A stay already over has nothing left to change.
  if (checkOutOf(stayDate, duration) <= today) return { ok: false, error: "This stay has already ended." };

  const note = String(body?.note ?? "").trim().slice(0, NOTE_MAX);

  if (kind === "cancel") return { ok: true, value: { kind, stayDate, room, duration, newDate: "", newDuration: 0, note } };

  const newDate = String(body?.newDate ?? "").slice(0, 10);
  const newDuration = Number(body?.newDuration);
  if (!isDay(newDate) || !nightsOk(newDuration, NEW_NIGHTS_MAX)) return { ok: false, error: "Which nights would you like instead?" };
  if (newDate < today) return { ok: false, error: "The new dates have already passed." };
  if (newDate === stayDate && newDuration === duration) return { ok: false, error: "Those are the dates you already have." };
  return { ok: true, value: { kind, stayDate, room, duration, newDate, newDuration, note } };
};

const span = (firstNight: string, nights: number) => {
  const a = parseISO(firstNight);
  const b = addDays(a, nights);
  return `${format(a, "EEE MMM d")} – ${format(b, "EEE MMM d, yyyy")} (${nights} night${nights === 1 ? "" : "s"})`;
};

/**
 * What lands in the host's TiBook inbox. English whatever language the guest
 * reads TiBook in: the host reads it (TIBOOK.md, "Only what the guest reads is
 * translated"). Written as the guest speaking, because it sits in their thread.
 */
export const hostMessageFor = (r: StayChangeInput, roomName: string): string => {
  const where = roomName || "my room";
  const head =
    r.kind === "cancel"
      ? `Cancellation request: please cancel my stay in ${where}, ${span(r.stayDate, r.duration)}.`
      : `Change request: I'd like to move my stay in ${where} from ${span(r.stayDate, r.duration)} to ${span(r.newDate, r.newDuration)}.`;
  return r.note ? `${head}\n\n${r.note}` : head;
};

/**
 * The guest's own stay, found the way TiBook's "Your Bookings" found it: the
 * calendar's nights for this phone. Without this anyone could ask the host to
 * cancel a stranger's booking by guessing a date, and the request would arrive
 * looking like the guest's own. Matched by first night and room — not nights,
 * which TiBook may have merged across a re-synced duplicate.
 */
export const findGuestStay = async (
  host: string,
  phone: string,
  stayDate: string,
  room: string
): Promise<{ guestName: string; duration: number } | null> => {
  const calendar = await Calendar.findOne({ host });
  if (!calendar) return null;
  const stays: any[] = await (dayResolvers.Query.calendarBookingsByGuest as any)(null, {
    calendarId: String(calendar._id),
    phone,
  });
  const stay = stays.find((s) => String(s.date).slice(0, 10) === stayDate && String(s.room) === room);
  return stay ? { guestName: String(stay.guestName ?? ""), duration: Number(stay.duration) || 0 } : null;
};
