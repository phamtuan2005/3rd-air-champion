import { addDays, format } from "date-fns";
import mongoose from "mongoose";
import AirbnbText from "../model/airbnbTextSchema";
import Day from "../model/daySchema";
import Host from "../model/hostSchema";
import Room from "../model/roomSchema";
import { dayResolvers } from "../graphql/resolvers/day";
import { firstNameOf } from "./airbnbNames";
import { AirbnbAlert } from "./airbnbAlertText";
import { addNights, houseToday, keyOf, localDate } from "./houseNights";
import { pushToHost } from "./pushAlert";

// What TiMag does with an alert from AirBnB (host, 2026-12-24): check what is
// going on, put a new booking on the calendar, and say what is left for the
// host. Reading the words is util/airbnbAlertText; this is the calendar.
//
// It runs right after each sync (jobs/autoSync), inside the same lock, so
// AirBnB's own calendar has had its say first and two writes never race.
//
// A booking gets in one of three ways, surest first:
//
//  1. AirBnB's calendar has it. The sync wrote it; the alert only adds the
//     guest's name, which AirBnB's calendar never carries.
//  2. The AirBnB APP's alert says it is confirmed, with room, dates and nights.
//     It is entered as the host enters a last-minute stay by hand. AirBnB's
//     calendar often never lists those at all, and an empty night is one TiBook
//     can sell. Never from a TEXT saying the same: anyone can text the host's
//     phone "Airbnb: Reservation confirmed…", and a made-up stay would take the
//     room off TiBook. A text that AirBnB's calendar does not back waits for 3.
//  3. The host taps "Add to calendar". Used when AirBnB did not say enough: a
//     guest's message about a stay can be a booking, a request or a question,
//     and TiMag cannot open AirBnB to look.
//
// A stay entered by 2 or 3 is marked fromAlert, so that when AirBnB's calendar
// does list it, it becomes that same stay (bookAirBnB) and not a second one.
//
// Nothing here ever writes to a guest, answers a request or takes a stay off.

/** How long AirBnB's calendar gets to catch up before "not there" is an answer. */
export const SETTLE_MS = 9.5 * 60 * 1000;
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
  numberOfGuests: number;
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
        numberOfGuests: b.numberOfGuests ?? 1,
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
  await AirbnbText.create({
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
};

interface Found {
  state: "open" | "done";
  headline: string;
  detail: string;
  canAdd?: boolean;
  /** Buzz the phone: something was done, or waits for the host. */
  tell?: boolean;
}

/** Every alert still waiting, against the calendar as it stands. `synced`: AirBnB's calendar was read just now. */
export const checkAirbnbAlerts = async (host: any, synced: boolean, now = new Date()): Promise<void> => {
  const waiting: any[] = await AirbnbText.find({ host: host._id, state: { $in: ["checking", "open"] } })
    .sort({ createdAt: 1 })
    .lean();
  if (waiting.length === 0) return;
  const today = houseToday(now);
  const rooms = await activeRooms(host._id);
  const roomName = (id: any) => rooms.find((r) => r.id === String(id))?.name ?? "";

  for (const a of waiting) {
    try {
      // Read again for each: the one before may have added a stay.
      const found = await lookInto(host, a, await loadStays(host, today), { synced, now, today, roomName });
      if (!found) continue;
      // Only if it is still as it was read: the host may have tapped meanwhile.
      const saved = await AirbnbText.updateOne(
        { _id: a._id, state: a.state },
        { $set: { state: found.state, headline: found.headline, detail: found.detail, canAdd: !!found.canAdd } },
      );
      if (saved.modifiedCount && found.tell && a.state === "checking") {
        await pushToHost(
          String(host._id),
          { title: found.headline, body: found.detail, tag: `airbnb-${a._id}`, url: "/mag?open=airbnb" },
          "airbnb",
        ).catch(() => undefined);
      }
    } catch (error: any) {
      console.error("[AirBnB alert] check failed:", error?.message ?? error);
    }
  }
};

const lookInto = async (
  host: any,
  a: any,
  stays: Stay[],
  ctx: { synced: boolean; now: Date; today: string; roomName: (id: any) => string },
): Promise<Found | null> => {
  const who = a.guest || "A guest";
  const when = datesInWords(a.startDate, a.nights);
  const settled = ctx.now.getTime() - new Date(a.createdAt).getTime() >= SETTLE_MS;
  const stay = a.kind === "other" ? null : findStay(a, stays);
  const over = a.startDate && addNights(a.startDate, a.nights || 1) < ctx.today;
  // Nobody can act on a stay that has been and gone.
  if (a.state === "open" && over) return { state: "done", headline: a.headline, detail: a.detail };

  if (a.kind === "other") return { state: "done", headline: a.title || "AirBnB alert", detail: a.body };

  if (a.kind === "cancelled") {
    if (!a.startDate && !a.guest) return { state: "done", headline: "A reservation was cancelled", detail: "TiMag has read AirBnB's calendar again." };
    if (!stay) {
      if (a.state === "checking" && !settled && !ctx.synced) return null;
      return { state: "done", headline: `${who} cancelled`, detail: `${when ? `${when}. ` : ""}It is not on TiMag's calendar.` };
    }
    if (!settled) return null;
    return {
      state: "open",
      headline: `${who} cancelled${when ? `, ${when}` : ""}`,
      detail: `TiMag still has the stay in ${ctx.roomName(stay.room)}. ${stay.feed ? "AirBnB's calendar still lists it. If it stays, take it off yourself." : "It was entered by hand, so take it off yourself."}`,
      tell: a.state === "checking",
    };
  }

  // On the calendar: whatever was asked, there is a booking behind it.
  if (stay) {
    const room = ctx.roomName(stay.room);
    const span = datesInWords(stay.start, stay.nights);
    if (a.kind === "booked" && a.state === "checking") {
      const clash = await whoHasRoom(host, stay.room, stay.start, stay.nights, stay);
      // The name AirBnB's calendar never carries. Only into a blank.
      if (!stay.alias && a.guest) {
        await dayResolvers.Mutation.updateBookingGuest(null, {
          _id: stay.id,
          alias: a.guest,
          ...(a.guests > stay.numberOfGuests ? { numberOfGuests: a.guests } : {}),
        } as any);
      }
      if (clash)
        return {
          state: "open",
          headline: `${room} is booked twice, ${span}`,
          detail: `${who} booked it on AirBnB, and ${clash} has it too.`,
          tell: true,
        };
      return { state: "done", headline: `${who} booked ${room}, ${span}`, detail: "It is on the calendar.", tell: true };
    }
    if (a.kind === "change") return { state: "done", headline: `${who} asked for a change`, detail: `TiMag has ${room}, ${span}. Answer it on AirBnB.`, tell: a.state === "checking" };
    return { state: "done", headline: a.kind === "message" ? `${who} wrote` : `${who} booked ${room}, ${span}`, detail: `${room}, ${span}. The stay is on the calendar.` };
  }

  if (a.kind === "change") {
    return { state: "done", headline: `${who} asked for a change`, detail: `${when ? `${when}. ` : ""}Answer it on AirBnB. TiMag follows AirBnB's calendar.`, tell: true };
  }

  const room = a.room ? ctx.roomName(a.room) : "";
  const taken = room && a.startDate ? await whoHasRoom(host, String(a.room), a.startDate, a.nights || 1) : "";
  const inTheWay = taken === "blocked" ? "blocked in TiMag" : `${taken}'s in TiMag`;

  if (a.kind === "booked") {
    // Everything known and the room empty: in it goes, without waiting for
    // AirBnB's calendar, which lists a last-minute stay late or never.
    if (a.state === "checking" && a.from === "app" && room && a.startDate && a.nights && !taken && a.startDate >= ctx.today) {
      await enterStay(host, { room: String(a.room), startDate: a.startDate, nights: a.nights, guest: a.guest, guests: a.guests, code: a.code });
      return {
        state: "done",
        headline: `${who} booked ${room}, ${when}`,
        detail: "Added to the calendar from the alert. The payout is still to fill in.",
        tell: true,
      };
    }
    if (taken)
      return {
        state: "open",
        headline: `${who} booked ${room}, ${when}`,
        detail: `But ${room} is ${inTheWay} that night, so it was not added. Sort this one out first.`,
        tell: true,
      };
    // Something missing. AirBnB's calendar may still fill it in.
    if (a.state === "checking" && !settled) return null;
    const missing = [!room && "the room", !a.startDate && "the dates", a.startDate && !a.nights && "how many nights"].filter(Boolean).join(" and ");
    const byText = a.from !== "app" && !missing;
    return {
      state: "open",
      headline: `${who} booked${when ? `, ${when}` : ""}`,
      detail: byText
        ? "It came as a text and is not on AirBnB's calendar yet. If it is on AirBnB, add it."
        : `It is not on AirBnB's calendar yet${missing ? `, and the alert did not say ${missing}` : ""}. Fill it in to add it.`,
      canAdd: true,
      tell: true,
    };
  }

  // A second message about the same stay, or one the host already answered.
  const again = await AirbnbText.exists({
    _id: { $ne: a._id },
    host: host._id,
    kind: { $in: ["message", "request"] },
    guest: a.guest,
    startDate: a.startDate,
    listing: a.listing,
    createdAt: { $lt: a.createdAt, $gte: new Date(new Date(a.createdAt).getTime() - SAME_GUEST_DAYS * DAY_MS) },
    $or: [{ state: { $in: ["open", "checking"] } }, { dismissed: true }],
  });

  if (a.kind === "request") {
    if (again && a.state === "checking") return { state: "done", headline: `${who} asks to book`, detail: "Already on your list." };
    return {
      state: "open",
      headline: `${who} asks to book${room ? ` ${room}` : ""}${when ? `, ${when}` : ""}`,
      detail: taken
        ? `${room} is ${inTheWay} that night. Check before you accept it on AirBnB.`
        : "A request, not a booking yet. Answer it on AirBnB. Once you accept, TiMag adds it.",
      canAdd: true,
      tell: true,
    };
  }

  // A guest's message about a stay TiMag does not have.
  if (again && a.state === "checking") return { state: "done", headline: `${who} wrote again`, detail: when };
  if (!a.startDate) return { state: "done", headline: `${who} wrote`, detail: "TiMag could not tell which stay it is about." };
  if (a.state === "checking" && !settled) return null;
  return {
    state: "open",
    headline: `${who} wrote about ${when}${room ? `, ${room}` : ""}`,
    detail: taken
      ? `${room} is ${inTheWay} that night, so this needs a look on AirBnB.`
      : `${ctx.synced ? "The stay is not on AirBnB's calendar" : "TiMag could not read AirBnB's calendar"}. It may be a request, a question or a last-minute booking. Look on AirBnB, and if it is booked, add it here.`,
    canAdd: true,
    tell: true,
  };
};

/** The host's tap: it is booked, so put it in. Throws AlertError with words for the host. */
export const addFromAlert = async (host: any, alertId: string, e: Entry): Promise<void> => {
  const rooms = await activeRooms(host._id);
  if (!rooms.some((r) => r.id === e.room)) throw new AlertError("Pick a room.");
  if (!host.airbnbGuestId || !host.calendar) throw new AlertError("AirBnB is not set up on this account.");
  // Claimed first, so two taps cannot add it twice.
  const a: any = await AirbnbText.findOneAndUpdate(
    { _id: alertId, host: host._id, state: "open", canAdd: true },
    { $set: { state: "adding" } },
    { new: true },
  ).lean();
  if (!a) throw new AlertError("This one was already handled.");
  const giveBack = () => AirbnbText.updateOne({ _id: a._id, state: "adding" }, { $set: { state: "open" } });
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
