import { addDays, format } from "date-fns";
import mongoose from "mongoose";
import AirbnbText from "../model/airbnbTextSchema";
import Day from "../model/daySchema";
import Host from "../model/hostSchema";
import Room from "../model/roomSchema";
import CancelledStay from "../model/cancelledStaySchema";
import Charge from "../model/chargeSchema";
import { dayResolvers } from "../graphql/resolvers/day";
import { firstNameOf } from "./airbnbNames";
import { AirbnbAlert } from "./airbnbAlertText";
import { codeOf, endOf, goneStays, keepStay, putBack } from "./cancelledStays";
import { addNights, houseToday, keyOf, localDate } from "./houseNights";
import { whenFree } from "./houseLock";
import { guestsInWords } from "./guestsInWords";
import { pushToHost } from "./pushAlert";

// What TiMag does with an alert from AirBnB (host, 2026-12-24): check what is
// going on, put a new booking on the calendar, and say what is left for the
// host. Reading the words is util/airbnbAlertText; this is the calendar.
//
// Each alert is acted on the moment it arrives (firstLook) and checked again
// after every sync (checkAirbnbAlerts), both alone in the house (util/houseLock).
//
// The stay goes in AT ONCE when AirBnB's app gives the room and the dates and
// the room is free, whether the alert says "confirmed" or is a guest's message.
// It used to wait: ten minutes for AirBnB's calendar, then for the host's tap.
// Nadia wrote about Dec 31 the same minute her booking was confirmed, and the
// night stayed open on TiBook with nothing said (host, 2026-12-24: "If the
// bookings did not entered … right away, the chance of double booking will be
// higher"). For this house a message with dates nearly always comes with a
// booking, so that is the default, and the rare guest who was only asking is one
// tap: "They only asked, free the night".
//
// Not entered, only shown:
//  - a REQUEST in AirBnB's words: the host has not accepted it yet;
//  - a TEXT message: anyone can text the host's phone "Airbnb: Reservation
//    confirmed…", and a made-up stay would take the room off TiBook;
//  - a room somebody already has: said at once, nothing changed;
//  - a guest who cancelled, or whose stay was taken off, writing again;
//  - a room, date or length the alert does not give. Never a guess.
//
// A stay entered here is marked fromAlert, so when AirBnB's calendar lists it,
// it becomes that same stay (bookAirBnB) and not a second one. Until then the
// host can free it. If AirBnB's calendar still does not have it after a day, the
// host is told, and nothing is taken off: AirBnB often never lists a stay booked
// at the last minute, and an empty night by mistake is a double booking.
//
// A CANCELLATION takes the stay off at once (host, 2026-12-30: "by default we
// need to proactive remove the booking from TiMag … in order to get more booking
// ASAP"). It used to be left to AirBnB's calendar, which still listed Kain ten
// minutes after AirBnB had said the night was open again, and the sync never
// takes off a stay that starts today. So the one night that most needs selling
// was the one that stayed blocked. Taking off the wrong stay would sell a room
// somebody is in, so it happens by itself only when nothing is in doubt
// (whichCancelled); otherwise the card has a button.
//
// The fee goes into the profit with it, without a tap (host, 2026-12-30: "No
// need me to tap. Just add the fee and note in the AirBnB tab. Then later I can
// edit, if it is necessary"). AirBnB's alert gives no amount, so it is the
// stay's own payout, and the note says so: AirBnB may have given the guest some
// of it back. With no payout typed in there is no fee, never a made-up one.
//
// Nothing here ever writes to a guest or answers a request, and the only stays
// it takes off are its own and those AirBnB says are cancelled.

/** How long AirBnB's calendar gets to catch up before "not there" is an answer. */
export const SETTLE_MS = 9.5 * 60 * 1000;
/** After this long AirBnB's calendar has any stay it is ever going to list. */
const LISTED_BY_MS = 24 * 60 * 60 * 1000;
/** Booked this close to arrival, a stay often never reaches AirBnB's calendar. */
const LAST_MINUTE_DAYS = 2;
const SAME_GUEST_DAYS = 14;
const DAY_MS = 86_400_000;

export class AlertError extends Error {}

interface Stay {
  id: string;
  room: string;
  alias: string;
  start: string;
  nights: number;
  feed: boolean;
  fromAlert: boolean;
  numberOfGuests: number;
  /** The reservation's code, "" when TiMag does not have it. */
  code: string;
  /** When it was written on the calendar. */
  made: number;
}

/** Every AirBnB stay on the calendar around now, once each. */
const loadStays = async (host: any, today: string): Promise<Stay[]> => {
  const days: any[] = await Day.find({
    calendar: host.calendar,
    date: { $gte: new Date(`${addNights(today, -60)}T00:00:00Z`), $lt: new Date(`${addNights(today, 500)}T00:00:00Z`) },
    "bookings.guest": host.airbnbGuestId,
  })
    .select("date bookings")
    .lean();
  const stays: Stay[] = [];
  for (const day of days) {
    for (const b of day.bookings ?? []) {
      if (String(b.guest) !== String(host.airbnbGuestId) || !b.room || !b.startDate) continue;
      // A stay is written on every night it covers; it is counted where it starts.
      if (keyOf(b.startDate) !== keyOf(day.date)) continue;
      stays.push({
        id: String(b._id),
        room: String(b.room),
        alias: b.alias ?? "",
        start: keyOf(b.startDate),
        nights: b.duration ?? 1,
        feed: String(b.description ?? "").startsWith("Reservation URL"),
        fromAlert: !!b.fromAlert,
        numberOfGuests: b.numberOfGuests ?? 1,
        code: codeOf(b),
        made: mongoose.isValidObjectId(b._id) ? new mongoose.Types.ObjectId(String(b._id)).getTimestamp().getTime() : 0,
      });
    }
  }
  return stays;
};

const sameName = (a: string, b: string) => !!a && !!b && firstNameOf(a) === firstNameOf(b);

/** The stay an alert is about, or null. Never a guess between two. */
const findStay = (a: any, stays: Stay[]): Stay | null => {
  if (a.startDate) {
    const sameDay = stays.filter((s) => s.start === a.startDate);
    if (a.room) {
      // A message can come from anyone in the party, so its name decides
      // nothing. A booking or a cancellation names the guest it is for: under
      // another name on the same night, it is another reservation.
      const here = sameDay.filter(
        (s) => s.room === String(a.room) && (a.kind === "message" || !a.guest || !s.alias || sameName(s.alias, a.guest)),
      );
      return here.length === 1 ? here[0] : (here.find((s) => sameName(s.alias, a.guest)) ?? null);
    }
    // Room unknown: only the guest's name can say which. The dates alone would
    // take another guest's stay for this one and hide a booking.
    const theirs = sameDay.filter((s) => sameName(s.alias, a.guest));
    return theirs.length === 1 ? theirs[0] : null;
  }
  const today = houseToday();
  const theirs = stays.filter((s) => sameName(s.alias, a.guest) && addNights(s.start, s.nights) >= today);
  return theirs.length === 1 ? theirs[0] : null;
};

/**
 * Who has the room on any of these nights, in words, or "" when it is free.
 * With `except`, who has it BESIDES that stay; a block does not count then,
 * because blocking a room that AirBnB has sold is nobody's double booking.
 */
const whoHasRoom = async (host: any, room: string, start: string, nights: number, except?: Stay): Promise<string> => {
  const days: any[] = await Day.find({
    calendar: host.calendar,
    date: { $gte: new Date(`${start}T00:00:00Z`), $lt: new Date(`${addNights(start, Math.max(1, nights))}T00:00:00Z`) },
  })
    .populate("bookings.guest", "name alias")
    .sort({ date: 1 })
    .lean();
  for (const day of days) {
    if (!except && (day.isBlocked || (day.blockedRooms ?? []).some((r: any) => String(r) === room))) return "blocked";
    for (const b of day.bookings ?? []) {
      if (String(b.room) !== room) continue;
      const airbnb = String(b.guest?._id) === String(host.airbnbGuestId);
      if (except && airbnb && b.startDate && keyOf(b.startDate) === except.start) continue;
      return airbnb ? `${b.alias || "another AirBnB guest"}` : b.guest?.name || "another guest";
    }
  }
  return "";
};

const plural = (n: number) => `${n} night${n === 1 ? "" : "s"}`;
/** "Dec 24 to 25", the way the host reads a stay: in, then out. */
export const datesInWords = (start: string, nights: number) => {
  if (!start) return "";
  const from = localDate(start);
  if (!nights) return `from ${format(from, "MMM d")}`;
  const to = addDays(from, nights);
  return `${format(from, "MMM d")} to ${format(to, from.getMonth() === to.getMonth() ? "d" : "MMM d")}`;
};

interface Entry {
  room: string;
  startDate: string;
  nights: number;
  guest: string;
  guests: number;
  code?: string;
}

/** Puts one AirBnB stay on the calendar, as the host's own entry form does. */
const enterStay = async (host: any, e: Entry) => {
  const days: any[] = await dayResolvers.Mutation.bookDays(null, {
    calendar: host.calendar,
    date: `${e.startDate}T00:00:00`,
    guest: host.airbnbGuestId,
    isAirBnB: true,
    numberOfGuests: Math.max(1, e.guests || 1),
    room: e.room,
    duration: e.nights,
    reserved: false,
  } as any);
  const mine = days
    .flatMap((d: any) => d.bookings ?? [])
    .find((b: any) => String(b.room?._id ?? b.room) === e.room && b.startDate && keyOf(b.startDate) === e.startDate);
  if (!mine) throw new Error("the stay was not written");
  // Not `description`: a reservation link there would make it the feed's, and
  // the next sync would take it off for not being in the feed.
  await Day.updateMany(
    { calendar: host.calendar, date: { $gte: mine.startDate, $lte: mine.endDate } },
    {
      $set: {
        "bookings.$[b].fromAlert": true,
        "bookings.$[b].alias": e.guest,
        "bookings.$[b].confirmationCode": e.code ?? "",
      },
    },
    {
      arrayFilters: [
        {
          "b.guest": new mongoose.Types.ObjectId(String(host.airbnbGuestId)),
          "b.room": new mongoose.Types.ObjectId(e.room),
          "b.startDate": mine.startDate,
          "b.description": { $in: ["", null] },
        },
      ],
    },
  );
};

/** Takes off a stay this file entered, and only that: never the feed's, never the host's own. */
const takeOff = async (host: any, room: string, startDate: string): Promise<boolean> => {
  const mine = {
    room: new mongoose.Types.ObjectId(room),
    fromAlert: true,
    startDate: { $gte: new Date(`${startDate}T00:00:00Z`), $lt: new Date(`${addNights(startDate, 1)}T00:00:00Z`) },
    description: { $in: ["", null] },
  };
  const gone = await Day.updateMany({ calendar: host.calendar, bookings: { $elemMatch: mine } }, { $pull: { bookings: mine } } as any);
  return gone.modifiedCount > 0;
};

/** Which room a listing's name means here: the host's own answer first, then the name itself. */
export const roomForListing = (
  listing: string,
  roomName: string,
  learned: { listing?: string | null; room?: any }[],
  rooms: { id: string; name: string }[],
): string => {
  const taught = learned.find((l) => l.listing === listing.toLowerCase());
  if (listing && taught && rooms.some((r) => r.id === String(taught.room))) return String(taught.room);
  return rooms.find((r) => r.name.toLowerCase() === roomName.toLowerCase())?.id ?? "";
};

const activeRooms = async (hostId: any) =>
  ((await Room.find({ host: hostId, active: true }).select("_id name").lean()) as any[]).map((r) => ({
    id: String(r._id),
    name: r.name as string,
  }));

/** Keeps an alert, to be checked after the next sync. The same alert twice in a day is one. */
export const saveAlert = async (hostId: any, text: string, a: AirbnbAlert, now = new Date()) => {
  const kept = text.slice(0, 2000);
  // Android posts a notification again whenever it changes anything about it.
  if (await AirbnbText.exists({ host: hostId, text: kept, createdAt: { $gte: new Date(now.getTime() - DAY_MS) } })) return;
  const host: any = await Host.findById(hostId).select("airbnbListingRooms").lean();
  const room = roomForListing(a.listing, a.roomName, host?.airbnbListingRooms ?? [], await activeRooms(hostId));
  const saved = await AirbnbText.create({
    host: hostId,
    text: kept,
    from: a.from,
    kind: a.kind,
    title: a.title,
    body: a.body.slice(0, 1000),
    guest: a.guest,
    guests: a.guests,
    startDate: a.startDate,
    nights: a.nights,
    listing: a.listing,
    code: a.code,
    room: room || null,
    state: "checking",
  });
  // Kept whatever happens here: the check after the sync says it then.
  await whenFree(String(hostId), () => firstLook(hostId, saved.toObject(), now)).catch((error: any) =>
    console.error("[AirBnB alert] first look failed:", error?.message ?? error),
  );
};

/** The same guest about the same stay, earlier in the last two weeks. */
const earlier = (host: any, a: any, more: Record<string, unknown> = {}) =>
  AirbnbText.exists({
    _id: { $ne: a._id },
    host: host._id,
    kind: { $in: ["message", "request"] },
    guest: a.guest,
    startDate: a.startDate,
    listing: a.listing,
    createdAt: { $lt: a.createdAt, $gte: new Date(new Date(a.createdAt).getTime() - SAME_GUEST_DAYS * DAY_MS) },
    ...more,
  });
/** Any alert that already put this guest's stay in, or that the host said no to. */
const enteredBefore = (host: any, a: any) =>
  AirbnbText.exists({
    _id: { $ne: a._id },
    host: host._id,
    guest: a.guest,
    room: a.room,
    startDate: a.startDate,
    $or: [{ entered: true }, { dismissed: true }],
  });
/** Still on the host's list, or answered by them. */
const ONGOING = { $or: [{ state: { $in: ["open", "checking"] } }, { dismissed: true }] };

interface Found {
  state: "checking" | "open" | "done";
  headline: string;
  detail: string;
  canAdd?: boolean;
  /** TiMag put the stay on the calendar for this alert. */
  entered?: boolean;
  /** Buzz the phone: something was done, or waits for the host. */
  tell?: boolean;
  /** A cancellation: see airbnbTextSchema. */
  stay?: any;
  canRemove?: boolean;
  hasFee?: boolean;
  /** Said on the phone after `detail`. The list reads the fee itself instead, as it is by then. */
  feeWords?: string;
}
interface Ctx {
  synced: boolean;
  now: Date;
  today: string;
  roomName: (id: any) => string;
}

/** What went in, short: this is read on a lock screen, at every booking (host, 2026-12-30). */
const howMany = (a: any) => {
  if (!(a.guests > 0)) return "Added with 1 guest. Change it if there are more.";
  // Whose number it is, since the host may know better than a line in a message.
  const theirs = a.kind === "message" && guestsInWords(a.body ?? "") === a.guests;
  return `Added with ${a.guests} guest${a.guests === 1 ? "" : "s"}${theirs ? `, as ${a.guest || "the guest"} wrote` : ""}.`;
};

const clashWords = (who: string, room: string, taken: string) =>
  taken === "blocked"
    ? `But ${room} is blocked in TiMag that night, so nothing was changed. Look on AirBnB now.`
    : `But ${taken} already has ${room} in TiMag that night, so nothing was changed. If ${who} is booked, this is a double booking. Look on AirBnB now.`;

/** The moment an alert arrives: enter it if it can be, say what it is, buzz. */
const firstLook = async (hostId: any, a: any, now: Date): Promise<void> => {
  const host: any = await Host.findById(hostId).select("_id calendar airbnbGuestId").lean();
  if (!host?.calendar || !host.airbnbGuestId) return;
  const rooms = await activeRooms(host._id);
  const found = await arrived(host, a, { synced: false, now, today: houseToday(now), roomName: (id) => rooms.find((r) => r.id === String(id))?.name ?? "" });
  await write(host, { ...a, state: "checking" }, found);
};

const write = async (host: any, a: any, f: Found) => {
  // Only if it is still as it was read: the host may have tapped meanwhile.
  const saved = await AirbnbText.updateOne(
    { _id: a._id, state: a.state },
    { $set: { state: f.state, headline: f.headline, detail: f.detail, canAdd: !!f.canAdd, entered: f.entered ?? !!a.entered, stay: f.stay ?? a.stay ?? null, canRemove: !!f.canRemove, hasFee: !!f.hasFee, seen: true } },
  );
  if (saved.modifiedCount && f.tell)
    // One tag per alert: the check's word replaces the first one on the phone.
    await pushToHost(String(host._id), { title: f.headline, body: [f.detail, f.feeWords].filter(Boolean).join(" "), tag: `airbnb-${a._id}`, url: "/mag?open=airbnb" }, "airbnb").catch(
      () => undefined,
    );
};

const arrived = async (host: any, a: any, ctx: Ctx): Promise<Found> => {
  const who = a.guest || "A guest";
  const when = datesInWords(a.startDate, a.nights);
  const room = a.room ? ctx.roomName(a.room) : "";

  if (a.kind === "other") return { state: "done", headline: a.title || "AirBnB alert", detail: a.body };
  if (a.kind === "cancelled") return (await handleCancelled(host, a, await loadStays(host, ctx.today), ctx)) ?? { state: "done", headline: a.headline, detail: a.detail };
  if (a.kind === "change")
    return { state: "done", headline: `${who} asked for a change`, detail: `${when ? `${when}. ` : ""}Answer it on AirBnB. TiMag follows AirBnB's calendar.`, tell: true };

  const stays = await loadStays(host, ctx.today);
  let stay = findStay(a, stays);

  if (a.kind === "request") {
    // The guest's note can come a moment before the request it belongs to, and
    // went in as a booking. AirBnB says it is not one yet, so it comes off.
    const early = stay?.fromAlert && !stay.feed && stay &&
      (await AirbnbText.exists({ host: host._id, kind: "message", guest: a.guest, room: stay.room, startDate: stay.start, entered: true, state: { $in: ["checking", "open"] } }));
    if (early && stay && (await takeOff(host, stay.room, stay.start))) {
      await AirbnbText.updateMany({ host: host._id, entered: true, state: { $in: ["checking", "open"] }, room: stay.room, startDate: stay.start }, { $set: { state: "done", entered: false, detail: "It was a request, so the stay came off again." } });
      stay = null;
    }
    if (stay) return { state: "done", headline: `${who} asked to book`, detail: `${ctx.roomName(stay.room)}, ${datesInWords(stay.start, stay.nights)}. The stay is on the calendar.` };
    if (!early && (await earlier(host, a, { kind: "request", ...ONGOING }))) return { state: "done", headline: `${who} asks to book`, detail: "Already on your list." };
    const taken = await inTheWay(host, a);
    return {
      state: "open",
      headline: `${who} asks to book${room ? ` ${room}` : ""}${when ? `, ${when}` : ""}`,
      detail: taken
        ? `${room} is ${taken === "blocked" ? "blocked" : `${taken}'s`} in TiMag that night. Check before you accept it on AirBnB.`
        : "A request, not a booking yet. Answer it on AirBnB. Once you accept, add it here.",
      canAdd: true,
      tell: true,
    };
  }

  // Booked, or a guest's message.
  if (stay) return onCalendar(host, a, stay, ctx, !(await earlier(host, a)) && !(await enteredBefore(host, { ...a, room: stay.room })));
  if (a.kind === "message" && (await earlier(host, a, ONGOING))) return { state: "done", headline: `${who} wrote again`, detail: when };
  if (a.kind === "message" && !a.startDate)
    return { state: "checking", headline: `${who} wrote`, detail: "Checking which stay it is about.", tell: true };

  const headline = `${who} booked${room ? ` ${room}` : ""}${when ? `, ${when}` : ""}`;
  const missing = [!room && "the room", !a.startDate && "the dates", a.startDate && !a.nights && "how many nights"].filter(Boolean).join(" and ");
  if (missing)
    return {
      state: "checking",
      headline: a.kind === "message" ? `${who} wrote${when ? ` about ${when}` : ""}` : headline,
      detail: a.listing && !room ? `TiMag does not know which room "${a.listing}" is. Pick it once to add the stay.` : `The alert did not say ${missing}. Fill it in to add the stay.`,
      canAdd: true,
      tell: true,
    };

  const moved = stays.some(
    (s) => s.room === String(a.room) && sameName(s.alias, a.guest) && s.start < addNights(a.startDate, a.nights) && addNights(s.start, s.nights) > a.startDate,
  );
  if (moved)
    return { state: "done", headline: `${who} wrote`, detail: `About ${when}. TiMag has their stay in ${room} on other dates, and follows AirBnB's calendar.`, tell: true };
  const taken = await inTheWay(host, a);
  if (taken) return { state: "open", headline, detail: clashWords(who, room, taken), tell: true };

  if (a.from !== "app")
    return { state: "checking", headline, detail: "It came as a text, so TiMag did not add it by itself. If it is on AirBnB, add it.", canAdd: true, tell: true };
  // A night already gone is history, and a guest who cancelled, or whose stay
  // the host took off, may still write. None of those is a new booking.
  const cancelled = await AirbnbText.exists({ host: host._id, kind: "cancelled", guest: a.guest, startDate: { $in: ["", a.startDate] }, createdAt: { $gte: new Date(ctx.now.getTime() - SAME_GUEST_DAYS * DAY_MS) } });
  if (a.startDate < ctx.today || (a.kind === "message" && (cancelled || (await enteredBefore(host, a)))))
    return { state: "open", headline: `${who} wrote about ${when}, ${room}`, detail: "The stay is not on the calendar. If it is booked on AirBnB, add it.", canAdd: true, tell: true };

  await enterStay(host, { room: String(a.room), startDate: a.startDate, nights: a.nights, guest: a.guest, guests: a.guests, code: a.code });
  return { state: "checking", entered: true, headline, detail: howMany(a), tell: true };
};

/** Who has the alert's room on its nights, "" when it is free or the alert does not say. */
const inTheWay = async (host: any, a: any) =>
  a.room && a.startDate ? whoHasRoom(host, String(a.room), a.startDate, a.nights || 1) : "";

/** The alert is about a stay TiMag has: name it if it is blank, and say if somebody else has the room too. */
const onCalendar = async (host: any, a: any, stay: Stay, ctx: Ctx, tell: boolean): Promise<Found> => {
  const who = a.guest || "A guest";
  const room = ctx.roomName(stay.room);
  const span = datesInWords(stay.start, stay.nights);
  // The name AirBnB's calendar never carries. Only into a blank, and only with
  // the room known: then no other stay fits.
  if (!stay.alias && a.guest && a.room) {
    await dayResolvers.Mutation.updateBookingGuest(null, {
      _id: stay.id,
      alias: a.guest,
      ...(a.guests > stay.numberOfGuests ? { numberOfGuests: a.guests } : {}),
    } as any);
  }
  const clash = await whoHasRoom(host, stay.room, stay.start, stay.nights, stay);
  if (clash)
    return { state: "open", headline: `${room} is booked twice, ${span}`, detail: `${stay.alias || who} has it on AirBnB, and ${clash} has it too.`, tell };
  const booked = a.kind === "booked";
  // Under another name, because anyone in the party can write.
  const under = stay.alias && a.guest && !sameName(stay.alias, a.guest) ? ` under ${stay.alias}` : "";
  return { state: "done", headline: booked ? `${who} booked ${room}, ${span}` : `${who} wrote`, detail: booked ? "It is on the calendar." : `${room}, ${span}. The stay is on the calendar${under}.`, tell };
};

/** Every alert still waiting, against the calendar as it stands. `synced`: AirBnB's calendar was read just now. */
export const checkAirbnbAlerts = async (host: any, synced: boolean, now = new Date()): Promise<void> => {
  if (synced) await stillListed(host, now).catch((error: any) => console.error("[AirBnB alert] still listed check failed:", error?.message ?? error));
  const waiting: any[] = await AirbnbText.find({ host: host._id, state: { $in: ["checking", "open"] } })
    .sort({ createdAt: 1 })
    .lean();
  if (waiting.length === 0) return;
  const rooms = await activeRooms(host._id);
  const ctx: Ctx = { synced, now, today: houseToday(now), roomName: (id) => rooms.find((r) => r.id === String(id))?.name ?? "" };

  for (const a of waiting) {
    try {
      // Read again for each: the one before may have changed a stay.
      const found = await lookInto(host, a, await loadStays(host, ctx.today), ctx);
      if (found) await write(host, a, found);
    } catch (error: any) {
      console.error("[AirBnB alert] check failed:", error?.message ?? error);
    }
  }
};

const lookInto = async (host: any, a: any, stays: Stay[], ctx: Ctx): Promise<Found | null> => {
  const who = a.guest || "A guest";
  const when = datesInWords(a.startDate, a.nights);
  const age = ctx.now.getTime() - new Date(a.createdAt).getTime();
  // Its first look is waiting for this very sync to finish. One that never came
  // (the server stopped just then) is done here.
  if (a.state === "checking" && !a.seen) return age < 60_000 ? null : arrived(host, a, ctx);
  // The stay is off already. What is in the room now is somebody else's.
  if (a.kind === "cancelled" && a.stay) return null;
  // Nobody can act on a stay that has been and gone.
  if (a.startDate && addNights(a.startDate, a.nights || 1) < ctx.today) return { state: "done", headline: a.headline, detail: a.detail };
  if (a.entered) return settleEntered(host, a, stays, ctx, age);

  const stay = findStay(a, stays);
  const settled = age >= SETTLE_MS;

  if (a.kind === "cancelled") return handleCancelled(host, a, stays, ctx);

  if (stay) {
    const found = await onCalendar(host, a, stay, ctx, a.state === "checking");
    // It was said to be missing something. Now AirBnB's calendar has it all.
    return a.kind === "message" && found.state === "done" && a.canAdd
      ? { ...found, headline: `${who} booked ${ctx.roomName(stay.room)}, ${datesInWords(stay.start, stay.nights)}` }
      : found;
  }
  if (a.kind === "message" && !a.startDate) return settled ? { state: "done", headline: `${who} wrote`, detail: "TiMag could not tell which stay it is about." } : null;
  // Already buzzed and on the list. From "being checked" to the host's alone.
  if (a.state === "checking") return settled ? { state: "open", headline: a.headline, detail: a.detail, canAdd: a.canAdd } : null;

  // The room was somebody's when it came. Freed since, the stay can go in.
  if (!a.canAdd && a.room && a.startDate && a.nights && !(await inTheWay(host, a)))
    return { state: "open", headline: a.headline, detail: `${ctx.roomName(a.room)} is free ${when} now. If ${who} is booked on AirBnB, add the stay.`, canAdd: true };
  return null;
};

/** After this long an alert may be about an earlier booking than the one on the calendar. */
const FRESH_MS = DAY_MS;

interface Which {
  /** The stay on the calendar, with any second copy of it. Empty: it is not there. */
  copies: Stay[];
  /** Why TiMag leaves it to the host's tap, "" when it is certain. */
  doubt: string;
  /** Kept when it came off, by the sync or by the host's own hand. */
  gone?: any;
  /** Who else has the room from that day. */
  other?: string;
}

/**
 * The stay a cancellation is about. Certain only when AirBnB's app names the
 * guest, the room and the dates, and the stay there is that guest's, has not
 * started before today and was on the calendar before the alert came: the room
 * may have been sold again since, to somebody else or to the same guest.
 */
const whichCancelled = async (host: any, a: any, stays: Stay[], ctx: Ctx): Promise<Which> => {
  const gone = await goneStays(host.calendar, a);
  const exact = !!a.room && !!a.startDate;
  const here = exact ? stays.filter((s) => s.room === String(a.room) && s.start === a.startDate) : [];
  // The host took it off, and AirBnB's calendar brought it back, now nameless:
  // the code says it is the same one.
  const codes = [a.code, ...gone.filter((g) => g.by === "host").map((g) => g.code)].filter(Boolean);
  const byCode = here.filter((s) => s.code && codes.includes(s.code));
  const fits = here.filter((s) => !a.code || !s.code || s.code === a.code);
  // With no name in the alert, whoever is there: said, never taken off unasked.
  const named = fits.filter((s) => !a.guest || sameName(s.alias, a.guest));
  const guess = exact ? null : findStay(a, stays);
  const arrivedAt = new Date(a.createdAt).getTime();
  // A nameless stay written after the alert is most likely the next guest's.
  const nameless = fits.filter((s) => !s.alias && s.made <= arrivedAt);
  const copies = byCode.length
    ? [...byCode, ...named.filter((n) => !n.code)] // and the host's own copy of it
    : named.length
      ? named
      : guess
        ? [guess]
        : nameless;
  const s = copies[0];
  if (!s) return { copies, doubt: "", gone: gone[0], other: here[0] && (here[0].alias || "Another AirBnB guest") };

  const age = ctx.now.getTime() - arrivedAt;
  const doubt =
    new Set(copies.map((c) => c.code).filter(Boolean)).size > 1
      ? "TiMag has more than one reservation there, so it changed nothing. Take the right one off yourself."
      : a.from !== "app"
        ? "It came as a text, which anyone can send, so TiMag did not take the stay off by itself."
        : !exact
          ? "The alert does not say which room and which dates."
          : s.start < ctx.today
            ? "The stay has already started. Make sure nobody is in the room."
            : age > FRESH_MS
              ? "The alert is more than a day old. Check on AirBnB that they have not booked again."
              : byCode.length
                ? ""
                : !a.guest
                  ? `The alert does not name the guest. TiMag has ${s.alias || "no name"} there.`
                  : !s.alias
                    ? "The stay has no name in TiMag, so check that it is theirs."
                    : s.made > arrivedAt || gone.some((g) => g.by === "feed" && g.code !== s.code)
                      ? "They may have booked again. Check on AirBnB."
                      : "";
  return { copies, doubt, gone: gone[0] };
};

/** Takes a cancelled stay off, for good: the sync leaves it out from here on. */
const takeOffCancelled = async (host: any, copies: Stay[], alertId: any) => {
  const kept: any[] = [];
  for (const s of copies) {
    const rec = await keepStay(host.calendar, s.id, "alert", alertId);
    // Never taken off without being kept: the code and the payout go with it.
    if (!rec) throw new Error("the stay could not be kept");
    kept.push(rec);
    await dayResolvers.Mutation.unbookGuest(null, { _id: s.id } as any);
  }
  // Typed in by hand AND listed by AirBnB: one stay, whichever has the payout.
  const main = kept.find((k) => k.code) ?? kept[0];
  const payout = Math.max(...kept.map((k) => k.payout));
  if (payout !== main.payout) await CancelledStay.updateOne({ _id: main._id }, { $set: { payout } });
  return main;
};

const dollars = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Writes the fee down as a guest charge, like every fee whose stay is gone
 * (chargeSchema), so it counts in the profit of the month the guest cancelled
 * in. It has the alert's own id: a second look finds it there.
 */
const writeFee = async (host: any, a: any, rec: any, amount: number) => {
  const set = () => Charge.updateOne({ _id: a._id, host: host._id }, { $set: { amount } });
  if ((await set()).matchedCount) return;
  const room = rec?.room ?? a.room;
  const roomName = room ? (((await Room.findById(room).select("name").lean()) as any)?.name ?? "") : "";
  const start = rec?.startDate ?? a.startDate ?? "";
  const nights = rec?.nights ?? a.nights ?? 0;
  try {
    await Charge.create({
      _id: a._id,
      host: host._id,
      guest: host.airbnbGuestId,
      alias: a.guest || rec?.alias || "",
      label: "Cancellation",
      amount,
      // The day they cancelled, not the day this was looked at.
      date: houseToday(new Date(a.createdAt)),
      note: [roomName, datesInWords(start, nights), "cancelled on AirBnB"].filter(Boolean).join(", "),
      // AirBnB pays it out by itself: nobody is to be chased for it.
      paid: true,
      roomName,
      stayStart: start,
      stayNights: nights,
    });
  } catch (error: any) {
    // Written by another look or tap at the same moment.
    if (error?.code !== 11000) throw error;
    await set();
  }
};

/** A cancellation fee the host has already typed into Guest charges for this stay. */
const ownFee = async (host: any, a: any, start: string) => {
  const day = houseToday(new Date(a.createdAt));
  const rows: any[] = await Charge.find({
    _id: { $ne: a._id },
    host: host._id,
    guest: host.airbnbGuestId,
    label: "Cancellation",
    date: { $gte: addNights(day, -2) },
    stayStart: { $in: ["", null, start] },
  }).select("alias amount").lean();
  return rows.find((c) => sameName(c.alias, a.guest));
};

/** Counts the cancelled stay's payout as the fee, and says what was done. Never stands in the way of the stay coming off. */
const addFee = async (host: any, a: any, rec: any): Promise<Pick<Found, "hasFee" | "feeWords">> => {
  try {
    const own = await ownFee(host, a, rec.startDate);
    if (own) return { hasFee: false, feeWords: `Your own charge of ${dollars(own.amount)} counts already.` };
    if (!(rec.payout > 0)) return { hasFee: true, feeWords: "No fee was added, because TiMag has no payout for the stay." };
    await writeFee(host, a, rec, rec.payout);
    return { hasFee: true, feeWords: `${dollars(rec.payout)} was added to your profit, the stay's payout.` };
  } catch (error: any) {
    console.error("[AirBnB alert] fee not added:", error?.message ?? error);
    return { hasFee: true, feeWords: "The fee could not be added. Add it in TiMag." };
  }
};

/** What the calendar looks like once the stay is off. */
const offNow = async (host: any, s: Stay, room: string) => {
  const taken = await whoHasRoom(host, s.room, s.start, s.nights);
  return `TiMag took the stay off ${room}${taken === "blocked" ? ", but the room is blocked in TiMag" : taken ? `. ${taken} has the room` : ", so the room is open again"}.`;
};

/** A cancellation: take the stay off and count its fee, or say why not. */
const handleCancelled = async (host: any, a: any, stays: Stay[], ctx: Ctx): Promise<Found | null> => {
  const who = a.guest || "A guest";
  const when = datesInWords(a.startDate, a.nights);
  const headline = `${who} cancelled${when ? `, ${when}` : ""}`;
  if (!a.startDate && !a.guest) return { state: "done", headline: "A reservation was cancelled", detail: "TiMag is reading AirBnB's calendar again.", tell: !a.seen };

  // The app and the text say the same thing: one card, one question.
  const said = ((await AirbnbText.find({
    _id: { $ne: a._id },
    host: host._id,
    kind: "cancelled",
    startDate: a.startDate,
    createdAt: { $gte: new Date(new Date(a.createdAt).getTime() - SAME_GUEST_DAYS * DAY_MS) },
  }).select("guest room state stay hasFee canRemove dismissed").lean()) as any[]).filter(
    // Not every text names the guest. The same room and day is the same one.
    (o) => sameName(o.guest, a.guest) || ((!o.guest || !a.guest) && !!a.room && String(o.room) === String(a.room)),
  );

  const which = await whichCancelled(host, a, stays, ctx);
  const s = which.copies[0];
  if (s) {
    const room = ctx.roomName(s.room);
    if (which.doubt && said.some((o) => o.state === "open" && o.canRemove)) return { state: "done", headline, detail: "Already on your list." };
    if (which.doubt)
      return {
        state: "open",
        headline,
        detail: `${room}, ${datesInWords(s.start, s.nights)}, is still on TiMag's calendar. ${which.doubt}`,
        canRemove: new Set(which.copies.map((c) => c.code).filter(Boolean)).size <= 1,
        tell: !a.seen,
      };
    const kept = await takeOffCancelled(host, which.copies, a._id);
    return { state: "done", headline, stay: kept._id, detail: await offNow(host, s, room), ...(await addFee(host, a, kept)), tell: true };
  }

  if (!which.gone && said.some((o) => o.stay || o.hasFee || o.dismissed)) return { state: "done", headline, detail: "The stay is off TiMag's calendar." };

  if (which.gone) {
    await CancelledStay.updateOne(
      { _id: which.gone._id },
      // Only the app's word keeps a reservation out of the sync.
      { $set: { alert: a._id, ...(a.from === "app" ? { stopped: true, stoppedAt: new Date() } : {}) } },
    );
    return { state: "done", headline, stay: which.gone._id, detail: "The stay is off TiMag's calendar.", ...(await addFee(host, a, which.gone)), tell: !a.seen };
  }
  if (!a.startDate) return { state: "done", headline, detail: "TiMag does not find their stay on its calendar.", tell: !a.seen };
  const other = which.other ? ` ${which.other} has ${ctx.roomName(a.room)} from that day, and nothing was changed.` : "";
  // No stay, so no payout to go by. The host can still add a fee on the note.
  return { state: "done", headline, hasFee: true, detail: `TiMag does not find their stay on its calendar.${other}`, feeWords: "No fee was added.", tell: !a.seen };
};

/** AirBnB's calendar has dropped a cancelled stay by now. One it still lists may not be cancelled at all. */
const STILL_LISTED_MS = 6 * 60 * 60 * 1000;
const stillListed = async (host: any, now: Date) => {
  const kept: any[] = await CancelledStay.find({ calendar: host.calendar, stopped: true, restored: false, warned: false, listedAt: { $ne: null } }).lean();
  for (const rec of kept) {
    if (new Date(rec.listedAt).getTime() - new Date(rec.stoppedAt).getTime() < STILL_LISTED_MS) continue;
    await CancelledStay.updateOne({ _id: rec._id }, { $set: { warned: true } });
    const a: any = rec.alert && endOf(rec) > houseToday(now) ? await AirbnbText.findById(rec.alert).lean() : null;
    if (!a) continue;
    await AirbnbText.updateOne({ _id: a._id }, { $set: { dismissed: false } });
    await write(host, a, {
      state: "open",
      headline: a.headline,
      detail: "AirBnB's calendar still lists this stay, hours after the alert. Check on AirBnB. If they are coming after all, put the stay back.",
      hasFee: a.hasFee,
      tell: true,
    });
  }
};

/** A stay TiMag entered from an alert, until AirBnB's calendar lists it or the host answers. */
const settleEntered = async (host: any, a: any, stays: Stay[], ctx: Ctx, age: number): Promise<Found | null> => {
  const here = stays.filter((s) => s.room === String(a.room));
  const mine = here.find((s) => s.fromAlert && !s.feed && s.start === a.startDate);
  const ends = (s: { start: string; nights: number }) => addNights(s.start, s.nights);
  // AirBnB sells a room once a night, so what its calendar has on these nights
  // is this stay, changed or not.
  const fed = here.find((s) => s.feed && s.start < ends({ start: a.startDate, nights: a.nights }) && ends(s) > a.startDate);

  if (fed) {
    // Both there: AirBnB has it from another day, or the two were written at the
    // same moment. AirBnB's stays, with the name and the count of this one.
    if (mine && (await takeOff(host, mine.room, mine.start)) && (!fed.alias || mine.numberOfGuests > fed.numberOfGuests)) {
      await dayResolvers.Mutation.updateBookingGuest(null, {
        _id: fed.id,
        ...(fed.alias ? {} : { alias: mine.alias }),
        ...(mine.numberOfGuests > fed.numberOfGuests ? { numberOfGuests: mine.numberOfGuests } : {}),
      } as any);
    }
    const span = datesInWords(fed.start, fed.nights);
    const moved = fed.start !== a.startDate || fed.nights !== a.nights;
    return {
      state: "done",
      headline: `${a.guest || "A guest"} booked ${ctx.roomName(fed.room)}, ${span}`,
      detail: moved ? "AirBnB's calendar has these dates, so TiMag took them." : "AirBnB's calendar has it too.",
      tell: moved,
    };
  }
  if (!mine) return { state: "done", headline: a.headline, detail: "The stay was taken off the calendar." };
  if (age < LISTED_BY_MS || a.state !== "checking") return null;

  const booked = houseToday(new Date(a.createdAt));
  // The host said it is right, or AirBnB may never list it: nothing to ask.
  if (a.dismissed || a.startDate < addNights(booked, LAST_MINUTE_DAYS)) return { state: "done", headline: a.headline, detail: a.detail };
  if (!ctx.synced) return null;
  return {
    state: "open",
    entered: true,
    headline: a.headline,
    detail: "After a day, AirBnB's calendar still does not have this stay. TiMag kept the night. If they only asked, free it.",
    tell: true,
  };
};

/** The stay an alert put in, if it is still the alert's to change. */
const enteredAlert = async (host: any, alertId: string) => {
  const a: any = await AirbnbText.findOne({ _id: alertId, host: host._id, entered: true }).lean();
  if (!a) throw new AlertError("This one was already handled.");
  const stay = (await loadStays(host, houseToday())).find((s) => s.room === String(a.room) && s.start === a.startDate && s.fromAlert);
  if (!stay) throw new AlertError("The stay is not on the calendar any more.");
  return { a, stay };
};

/** The host's tap: they were only asking. Takes TiMag's own entry off, never a stay AirBnB lists. */
export const freeFromAlert = (host: any, alertId: string): Promise<void> =>
  whenFree(String(host._id), async () => {
    const { a, stay } = await enteredAlert(host, alertId);
    if (stay.feed) throw new AlertError("AirBnB's calendar has this stay, so it is booked. Cancel it on AirBnB.");
    if (!(await takeOff(host, stay.room, stay.start))) throw new AlertError("The stay is not on the calendar any more.");
    // Dismissed, so the same guest writing again does not put it back.
    await AirbnbText.updateOne({ _id: a._id }, { $set: { state: "done", entered: false, dismissed: true, canAdd: false } });
  });

/** The host says how many are coming, which AirBnB's alert does not. */
export const setAlertGuests = async (host: any, alertId: string, guests: number): Promise<void> => {
  const { a, stay } = await enteredAlert(host, alertId);
  // Through the booking's own edit, which turns the sofa bed on at three.
  await dayResolvers.Mutation.updateBookingGuest(null, { _id: stay.id, numberOfGuests: guests } as any);
  await AirbnbText.updateOne({ _id: a._id }, { $set: { guests, detail: `On the calendar with ${guests} guest${guests === 1 ? "" : "s"}.` } });
};

/** The host's tap: it is booked, so put it in. Throws AlertError with words for the host. */
export const addFromAlert = (host: any, alertId: string, e: Entry): Promise<void> => whenFree(String(host._id), () => addStay(host, alertId, e));

const addStay = async (host: any, alertId: string, e: Entry): Promise<void> => {
  const rooms = await activeRooms(host._id);
  if (!rooms.some((r) => r.id === e.room)) throw new AlertError("Pick a room.");
  if (!host.airbnbGuestId || !host.calendar) throw new AlertError("AirBnB is not set up on this account.");
  // Claimed first, so two taps cannot add it twice.
  const a: any = await AirbnbText.findOneAndUpdate(
    // Also while it is still being checked: the host may have looked on AirBnB.
    { _id: alertId, host: host._id, state: { $in: ["open", "checking"] }, canAdd: true },
    { $set: { state: "adding" } },
  ).lean();
  if (!a) throw new AlertError("This one was already handled.");
  const giveBack = () => AirbnbText.updateOne({ _id: a._id, state: "adding" }, { $set: { state: a.state } });
  try {
    const stays = await loadStays(host, houseToday());
    const already = findStay({ kind: "booked", room: e.room, startDate: e.startDate, guest: e.guest }, stays);
    if (!already) {
      const taken = await whoHasRoom(host, e.room, e.startDate, e.nights);
      if (taken) throw new AlertError(taken === "blocked" ? "That room is blocked on one of those nights." : `${taken} already has that room on one of those nights.`);
      await enterStay(host, { ...e, code: a.code });
    }
  } catch (error) {
    await giveBack();
    throw error;
  }
  const name = rooms.find((r) => r.id === e.room)!.name;
  await AirbnbText.updateOne(
    { _id: a._id },
    {
      $set: {
        state: "done",
        canAdd: false,
        room: e.room,
        headline: `${e.guest || "A guest"} booked ${name}, ${datesInWords(e.startDate, e.nights)}`,
        detail: `You added it, ${plural(e.nights)}.`,
      },
    },
  );
  // A listing renamed on AirBnB is asked about once, not at every alert.
  if (a.listing && !a.room) {
    const listing = String(a.listing).toLowerCase();
    await Host.updateOne({ _id: host._id }, { $pull: { airbnbListingRooms: { listing } } });
    await Host.updateOne({ _id: host._id }, { $push: { airbnbListingRooms: { listing, room: e.room } } });
  }
};

/** The host's tap on a cancellation TiMag was not certain about: it is this stay, take it off. */
export const removeCancelled = (host: any, alertId: string): Promise<void> =>
  whenFree(String(host._id), async () => {
    const a: any = await AirbnbText.findOne({ _id: alertId, host: host._id, state: "open", canRemove: true }).lean();
    if (!a) throw new AlertError("This one was already handled.");
    const rooms = await activeRooms(host._id);
    const now = new Date();
    const ctx: Ctx = { synced: false, now, today: houseToday(now), roomName: (id) => rooms.find((r) => r.id === String(id))?.name ?? "" };
    const { copies } = await whichCancelled(host, a, await loadStays(host, ctx.today), ctx);
    if (!copies.length) throw new AlertError("The stay is not on the calendar any more.");
    const kept = await takeOffCancelled(host, copies, a._id);
    const detail = await offNow(host, copies[0], ctx.roomName(copies[0].room));
    const { hasFee } = await addFee(host, a, kept);
    await AirbnbText.updateOne({ _id: a._id }, { $set: { state: "done", canRemove: false, stay: kept._id, detail, hasFee: !!hasFee } });
  });

/** The host's own figure for a cancellation, in place of the payout TiMag went by. 0: AirBnB pays nothing for it. */
export const setCancellationFee = async (host: any, alertId: string, amount: number): Promise<void> => {
  if (!host.airbnbGuestId) throw new AlertError("AirBnB is not set up on this account.");
  const a: any = await AirbnbText.findOne({ _id: alertId, host: host._id, hasFee: true }).lean();
  if (!a) throw new AlertError("This one was already handled.");
  if (amount === 0) await Charge.deleteOne({ _id: a._id, host: host._id });
  else await writeFee(host, a, a.stay ? await CancelledStay.findById(a.stay).lean() : null, amount);
};

/** The host's tap: they are coming after all. */
export const putStayBack = (host: any, alertId: string): Promise<void> =>
  whenFree(String(host._id), async () => {
    const a: any = await AirbnbText.findOne({ _id: alertId, host: host._id, state: { $in: ["open", "done"] }, stay: { $ne: null } }).lean();
    const rec: any = a && (await CancelledStay.findOne({ _id: a.stay, stopped: true, restored: false }).lean());
    if (!rec) throw new AlertError("This one was already handled.");
    if (endOf(rec) <= houseToday()) throw new AlertError("That stay is over.");
    const taken = await whoHasRoom(host, String(rec.room), rec.startDate, rec.nights);
    if (taken) throw new AlertError(taken === "blocked" ? "That room is blocked on one of those nights." : `${taken} already has that room on one of those nights.`);
    await putBack(rec);
    // This alert's fee was for a cancellation that did not happen.
    await Charge.deleteOne({ _id: a._id, host: host._id });
    await AirbnbText.updateOne({ _id: a._id }, { $set: { state: "done", hasFee: false, detail: "You put the stay back on the calendar." } });
  });
