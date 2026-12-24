import crypto from "crypto";
import Day from "../model/daySchema";
import Host from "../model/hostSchema";
import Room from "../model/roomSchema";
import { addNights, houseToday, keyOf } from "./houseNights";
import { tibookPublicOrigin } from "./tibookPublicOrigin";

// A calendar per room for AirBnB to IMPORT, so AirBnB blocks by itself every
// night that is taken outside it (host, 2026-12-24). Blocking by hand was the
// only way before, and the server's own bookings (a request booked on hold, a
// "Payment received" tap) never even raised the reminder a hand booking does:
// "it will cause double booking".
//
// Taken means: a stay of anyone but AirBnB's own guest, held ones included (a
// hold is not a vacancy), a room blocked in TiMag, or the whole house blocked.
// AirBnB's own stays are left out: they are AirBnB's already, and AirBnB lists
// the blocks it imports as "Not available", which the sync reads as a block,
// never as a booking (jobs/airbnbSync), so nothing comes back round.
//
// No names, no prices: the address is a secret, but it travels to AirBnB and
// sits in its settings. Only "taken", night by night.

/** Nights back, for a guest already in the house; nights ahead, past AirBnB's booking window. */
const BACK_NIGHTS = 1;
const AHEAD_NIGHTS = 550;

/** The nights this room is taken outside AirBnB, as yyyy-MM-dd, sorted. */
export const takenNights = async (host: { calendar?: any; airbnbGuestId?: any }, roomId: string, now = new Date()): Promise<string[]> => {
  if (!host.calendar) return [];
  const today = houseToday(now);
  const days: any[] = await Day.find({
    calendar: host.calendar,
    date: { $gte: new Date(`${addNights(today, -BACK_NIGHTS)}T00:00:00Z`), $lt: new Date(`${addNights(today, AHEAD_NIGHTS)}T00:00:00Z`) },
  })
    .select("date isBlocked blockedRooms bookings.room bookings.guest")
    .populate("bookings.guest", "name")
    .lean();
  const airbnb = host.airbnbGuestId ? String(host.airbnbGuestId) : "";
  const nights = new Set<string>();
  for (const day of days) {
    const taken =
      day.isBlocked ||
      (day.blockedRooms ?? []).some((r: any) => String(r) === roomId) ||
      (day.bookings ?? []).some(
        (b: any) =>
          String(b.room) === roomId &&
          b.guest &&
          String(b.guest._id) !== airbnb &&
          // As the Block AirBnB list tells them apart, for a house set up before airbnbGuestId.
          b.guest.name !== "AirBnB",
      );
    if (taken) nights.add(keyOf(day.date));
  }
  return [...nights].sort();
};

/** Runs of nights in a row: one event each, out the morning after the last. */
export const nightRuns = (nights: string[]): { start: string; end: string }[] => {
  const runs: { start: string; end: string }[] = [];
  for (const n of nights) {
    const last = runs[runs.length - 1];
    if (last && last.end === n) last.end = addNights(n, 1);
    else runs.push({ start: n, end: addNights(n, 1) });
  }
  return runs;
};

const ymd = (key: string) => key.replace(/-/g, "");

/** The iCalendar AirBnB reads. Lines end CRLF, as the format asks. */
export const blockCalendar = (roomId: string, nights: string[], now = new Date()): string => {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TT House//TiMag//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const r of nightRuns(nights)) {
    lines.push(
      "BEGIN:VEVENT",
      // Same night, same id, every time AirBnB reads it.
      `UID:${roomId}-${ymd(r.start)}@tthouse`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(r.start)}`,
      `DTEND;VALUE=DATE:${ymd(r.end)}`,
      "SUMMARY:Booked outside AirBnB",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
};

/** The secret in the addresses, made the first time it is asked for. */
export const exportToken = async (hostId: any): Promise<string> => {
  const host: any = await Host.findById(hostId).select("calendarExportToken").lean();
  if (host?.calendarExportToken) return host.calendarExportToken;
  const token = crypto.randomBytes(24).toString("hex");
  // Only if still none: two first looks at once agree on one secret.
  await Host.updateOne({ _id: hostId, calendarExportToken: { $in: ["", null] } }, { $set: { calendarExportToken: token } });
  return ((await Host.findById(hostId).select("calendarExportToken").lean()) as any).calendarExportToken;
};

/** One address per active room, for the host to paste into AirBnB. */
export const blockFeedAddresses = async (hostId: any) => {
  const token = await exportToken(hostId);
  const rooms: any[] = await Room.find({ host: hostId, active: true }).select("_id name").sort({ name: 1 }).lean();
  return rooms.map((r) => ({ room: r.name as string, url: `${tibookPublicOrigin()}/api/calendar-export/${token}/${r._id}.ics` }));
};
