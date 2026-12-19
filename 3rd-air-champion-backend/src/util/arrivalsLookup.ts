import mongoose from "mongoose";
import Host from "../model/hostSchema";
import Day from "../model/daySchema";
import Guest from "../model/guestSchema";
import { Arrival, LOOKAHEAD_DAYS, dayKey, shiftKey } from "./arrivingGuests";
import { GuestIdentity, StayStart, isReturningStay } from "./returningGuests";
import { HISTORY_WINDOW_DAYS, NightSample, StaySample } from "./roomLikelihood";

// The arrivals on the books for a host, over the window a set of cleanings can
// see. The date arithmetic itself lives in util/arrivingGuests, tested there;
// this is only the trip to the database, shared by TiWork's rota and TiMag's
// Hours queue so the two cannot report different guests for the same morning.
//
// Scoped to the host's own calendar. TiWork once read across every host document
// in the database and told a cleaner about a room that was not theirs.
//
// `withReturning`: also mark each arrival a returning guest's or not (see
// util/returningGuests). Asked for by TiWork only, since it costs a look back
// through the guests' earlier stays that TiMag's Hours queue does not need.
export const loadArrivals = async (
  hostId: unknown,
  cleanings: { date: string; roomId: string }[],
  { withReturning = false }: { withReturning?: boolean } = {},
): Promise<Arrival[]> => {
  if (cleanings.length === 0) return [];

  const host: any = await Host.findById(hostId).select("calendar");
  if (!host?.calendar) return [];

  const dates = cleanings.map((c) => c.date).sort();
  const from = new Date(dates[0] + "T00:00:00.000Z");
  const to = new Date(shiftKey(dates[dates.length - 1], LOOKAHEAD_DAYS) + "T23:59:59.999Z");

  const days: any[] = await Day.find({
    calendar: host.calendar,
    date: { $gte: from, $lte: to },
  }).select(
    "date bookings.room bookings.startDate bookings.endDate bookings.numberOfGuests bookings.sofaBed bookings.specialRequest bookings.earlyCheckin bookings.earlyCheckinAt bookings.guest bookings.alias bookings.description",
  );

  // Arrivals only: a booking is written onto every night of its stay, and the
  // guests this cleaning is for are the ones whose stay STARTS — not the ones
  // already halfway through it.
  const out: Arrival[] = [];
  const stays: StayStart[] = [];
  for (const day of days) {
    const key = dayKey(day.date);
    for (const b of day.bookings ?? []) {
      if (!b.room || !b.startDate) continue;
      if (dayKey(b.startDate) !== key) continue;
      stays.push(stayStartOf(b, key));
      out.push({
        date: key,
        roomId: String(b.room),
        guests: b.numberOfGuests || 1,
        sofaBed: !!b.sofaBed,
        specialRequest: String(b.specialRequest ?? "").trim(),
        earlyCheckin: !!b.earlyCheckin,
        earlyCheckinAt: b.earlyCheckin ? String(b.earlyCheckinAt ?? "") : "",
      });
    }
  }
  if (withReturning && out.length > 0) {
    const returning = await markReturning(hostId, host.calendar, stays);
    out.forEach((a, i) => (a.returning = returning[i]));
  }
  return out;
};

const stayStartOf = (b: any, start: string): StayStart => ({
  guestId: b.guest ? String(b.guest) : "",
  alias: String(b.alias ?? ""),
  description: String(b.description ?? ""),
  start,
  lastNight: b.endDate ? dayKey(b.endDate) : start,
});

// For each arriving stay, whether its guest has been here before. One look back
// through the earlier stays of only the guests arriving (and of the AirBnB
// placeholder, whose stays are told apart by alias), read one row per STAY.
const markReturning = async (hostId: unknown, calendar: unknown, stays: StayStart[]): Promise<boolean[]> => {
  const placeholder: any = await Guest.findOne({ host: hostId, name: "AirBnB" }).select("_id").lean();
  const placeholderId = placeholder?._id ? String(placeholder._id) : "";
  const guestIds = [...new Set(stays.map((s) => s.guestId).filter(Boolean))];
  if (guestIds.length === 0) return stays.map(() => false);

  const people: any[] = await Guest.find({ _id: { $in: guestIds.filter((id) => id !== placeholderId) } })
    .select("name phone")
    .lean();
  const guestsById = new Map<string, GuestIdentity>(
    people.map((g) => [String(g._id), { name: String(g.name ?? ""), phone: String(g.phone ?? "") }]),
  );

  const lookFor = [...new Set([...guestIds, ...(placeholderId ? [placeholderId] : [])])].map(
    (id) => new mongoose.Types.ObjectId(id),
  );
  const latest = stays.map((s) => s.start).sort()[stays.length - 1];
  // Grouped in the database to one row per stay: a stay is written onto every
  // night it covers, and a long one would otherwise come back once a night.
  const rows: any[] = await Day.aggregate([
    { $match: { calendar, date: { $lt: new Date(latest + "T00:00:00.000Z") } } },
    { $unwind: "$bookings" },
    {
      $match: {
        "bookings.guest": { $in: lookFor },
        "bookings.startDate": { $ne: null },
        // A night AirBnB closed is not a stay anybody had.
        "bookings.airbnbBlocked": { $ne: true },
      },
    },
    {
      $group: {
        _id: { guest: "$bookings.guest", alias: "$bookings.alias", startDate: "$bookings.startDate" },
        endDate: { $max: "$bookings.endDate" },
        description: { $first: "$bookings.description" },
      },
    },
  ]);
  const past: StayStart[] = rows.map((r) =>
    stayStartOf({ guest: r._id.guest, alias: r._id.alias, description: r.description, endDate: r.endDate }, dayKey(r._id.startDate)),
  );
  return stays.map((s) => isReturningStay(s, past, placeholderId, guestsById));
};

// The trailing history the likely-headcount estimate is measured off: how often
// each room sold, and how many people came when it did.
//
// Same trip, same scoping rules as loadArrivals above. Separate because it
// looks BACKWARD and that one looks forward, and a single query covering both
// would pull a season of Day documents to answer a question about next Tuesday.
export const loadRoomHistory = async (
  hostId: unknown,
  endKey: string,
  windowDays: number = HISTORY_WINDOW_DAYS,
): Promise<{ nights: NightSample[]; stays: StaySample[] }> => {
  const host: any = await Host.findById(hostId).select("calendar");
  if (!host?.calendar) return { nights: [], stays: [] };

  const from = new Date(shiftKey(endKey, -windowDays) + "T00:00:00.000Z");
  const to = new Date(shiftKey(endKey, -1) + "T23:59:59.999Z");

  const days: any[] = await Day.find({
    calendar: host.calendar,
    date: { $gte: from, $lte: to },
  }).select("date isBlocked blockedRooms bookings.room bookings.startDate bookings.numberOfGuests");

  // Every room the window has seen, so a night with no booking still counts as
  // a night that room failed to sell. Without this the denominator would only
  // ever contain nights the room was occupied, and every room would read 100%.
  const roomIds = new Set<string>();
  for (const day of days) {
    for (const b of day.bookings ?? []) if (b.room) roomIds.add(String(b.room));
    for (const r of day.blockedRooms ?? []) roomIds.add(String(r));
  }

  const nights: NightSample[] = [];
  const stays: StaySample[] = [];
  for (const day of days) {
    const key = dayKey(day.date);
    const blockedHere = new Set((day.blockedRooms ?? []).map((r: unknown) => String(r)));
    const occupiedHere = new Set(
      (day.bookings ?? []).filter((b: any) => b.room).map((b: any) => String(b.room)),
    );

    roomIds.forEach((roomId) => {
      nights.push({
        roomId,
        occupied: occupiedHere.has(roomId),
        blocked: !!day.isBlocked || blockedHere.has(roomId),
      });
    });

    // ONE VOTE PER STAY: only the night the stay STARTS. A booking is written
    // onto every night it covers, so counting them all would weight a long stay
    // once per night -- see roomPartySizeOdds.
    for (const b of day.bookings ?? []) {
      if (!b.room || !b.startDate) continue;
      if (dayKey(b.startDate) !== key) continue;
      stays.push({ roomId: String(b.room), guests: b.numberOfGuests || 1 });
    }
  }

  return { nights, stays };
};
