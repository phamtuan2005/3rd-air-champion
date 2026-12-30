import CancelledStay from "../model/cancelledStaySchema";
import Day from "../model/daySchema";
import { firstNameOf } from "./airbnbNames";
import { addNights, keyOf } from "./houseNights";
import { reservationCode, reservationMatch } from "./reservationCode";

// AirBnB stays that came off the calendar (model/cancelledStaySchema): kept
// before they are deleted, left out of the sync, and put back if it was a
// mistake. What an alert does with them is util/airbnbAlerts.

/** The code in the feed's reservation link, "" for a stay entered by hand. */
const feedCode = (description: string | null | undefined) => {
  const code = reservationCode(description);
  return code === (description ?? "") ? "" : code;
};
/** A booking's reservation code: the feed's, or the one typed in by hand. */
export const codeOf = (b: { description?: string | null; confirmationCode?: string | null }) =>
  feedCode(b.description) || (b.confirmationCode ?? "").toUpperCase();

/**
 * A Mongo condition for the nights of ONE AirBnB stay. They all share one guest
 * record, so "this guest in this room" would also take any other reservation on
 * those nights. A feed stay is found by its code, on whichever nights carry it;
 * a hand-entered one has no code there and is known by its span.
 */
export const oneAirbnbStay = (b: any) =>
  feedCode(b.description)
    ? { room: b.room, description: reservationMatch(b.description) }
    : {
        guest: b.guest,
        room: b.room,
        startDate: b.startDate,
        endDate: b.endDate,
        description: b.description || { $in: ["", null] },
      };

const time = (d: any) => (d ? new Date(d).getTime() : 0);
const isPartOf = (stay: any) => {
  const code = feedCode(stay.description);
  return (b: any) =>
    String(b.room) === String(stay.room) &&
    (code
      ? feedCode(b.description) === code
      : String(b.guest) === String(stay.guest) &&
        time(b.startDate) === time(stay.startDate) &&
        time(b.endDate) === time(stay.endDate) &&
        (b.description ?? "") === (stay.description ?? ""));
};

/**
 * Keeps a stay before it is taken off, once per reservation. Changes nothing on
 * the calendar. For an alert it also stops the sync from bringing it back.
 */
export const keepStay = async (calendar: any, bookingId: string, by: "alert" | "feed" | "host", alert: any = null): Promise<any> => {
  const day: any = await Day.findOne({ calendar, "bookings._id": bookingId }).lean();
  const stay = day?.bookings?.find((b: any) => String(b._id) === String(bookingId));
  if (!stay?.room) return null;
  const mine = isPartOf(stay);
  const days = ((await Day.find({ calendar, bookings: { $elemMatch: oneAirbnbStay(stay) } }).sort({ date: 1 }).lean()) as any[]).flatMap((d) =>
    d.bookings.filter(mine).map((booking: any) => ({ date: d.date, booking })),
  );
  if (days.length === 0) return null;
  const code = codeOf(stay);
  const alias = days.find((d) => d.booking.alias)?.booking.alias ?? "";
  const kept: Record<string, unknown> = {
    nights: stay.duration ?? days.length,
    alias,
    payout: Math.max(0, ...days.map((d) => d.booking.airbnbPrice ?? 0)),
    days,
  };
  return CancelledStay.findOneAndUpdate(
    {
      calendar,
      room: stay.room,
      startDate: keyOf(stay.startDate ?? days[0].date),
      code,
      restored: false,
      // Without a code only the name tells one stay from the next.
      ...(code ? {} : { alias }),
    },
    by === "alert"
      ? { $set: { ...kept, by, alert, stopped: true, stoppedAt: new Date(), warned: false } }
      : { $set: kept, $setOnInsert: { by } },
    { upsert: true, new: true },
  ).lean();
};

/** The sync found these reservations gone from AirBnB's calendar, and is about to take them off. */
export const keepDropped = async (calendar: any, stays: { room: string; description: string }[]) => {
  const seen = new Set<string>();
  for (const { room, description } of stays) {
    const code = feedCode(description);
    if (!code || seen.has(`${code}_${room}`)) continue;
    seen.add(`${code}_${room}`);
    const day: any = await Day.findOne({ calendar, bookings: { $elemMatch: { room, description: reservationMatch(description) } } }).lean();
    const b = day?.bookings.find((x: any) => String(x.room) === String(room) && feedCode(x.description) === code);
    if (b) await keepStay(calendar, String(b._id), "feed");
  }
};

/**
 * The codes of the reservations the sync must leave out, because AirBnB has told
 * the host they are cancelled. With `rooms`, what the feeds list just now, it is
 * also written down which of them are still there. AirBnB's calendar can go on
 * listing a stay after its own alert (Kain, 2026-12-30, still there ten minutes later on
 * the day of arrival), and taking that word for it would fill the room again.
 */
export const stoppedCodes = async <T extends { description?: string }>(
  calendar: any,
  rooms: { room: string; reserved: T[] }[] = [],
): Promise<Set<string>> => {
  const stopped: any[] = await CancelledStay.find({ calendar, stopped: true, restored: false, code: { $ne: "" } }).select("code").lean();
  const codes = new Set(stopped.map((s) => String(s.code)));
  const listed = rooms.flatMap((r) => r.reserved.map((e) => feedCode(e.description))).filter((c) => codes.has(c));
  if (listed.length)
    await CancelledStay.updateMany({ calendar, code: { $in: listed }, stopped: true, restored: false }, { $set: { listedAt: new Date() } });
  return codes;
};
/** Whether a feed reservation is one of those codes. */
export const isStopped = (codes: Set<string>, description: string | undefined) => codes.has(feedCode(description));

const LOOK_BACK_MS = 14 * 24 * 60 * 60 * 1000;
/** Stays of this guest that are off the calendar already, newest first, for an alert to belong to. */
export const goneStays = async (calendar: any, a: any): Promise<any[]> => {
  if (!a.guest) return [];
  const rows: any[] = await CancelledStay.find({
    calendar,
    restored: false,
    alert: { $in: [null, a._id] },
    ...(a.room ? { room: a.room } : {}),
    ...(a.startDate ? { startDate: a.startDate } : {}),
    updatedAt: { $gte: new Date(new Date(a.createdAt).getTime() - LOOK_BACK_MS) },
  })
    .sort({ updatedAt: -1 })
    .lean();
  return rows.filter((r) => r.alias && firstNameOf(r.alias) === firstNameOf(a.guest));
};

/** Puts a kept stay back on its nights, exactly as it was. The caller has checked that the room is free. */
export const putBack = async (rec: any) => {
  for (const { date, booking } of rec.days)
    await Day.updateOne(
      { calendar: rec.calendar, date, "bookings._id": { $ne: booking._id } },
      { $push: { bookings: booking }, $set: { isAirBnB: true } } as any,
      { upsert: true },
    );
  await CancelledStay.updateOne({ _id: rec._id }, { $set: { restored: true, stopped: false } });
};

/** The morning a kept stay would have checked out. */
export const endOf = (rec: { startDate: string; nights: number }) => addNights(rec.startDate, rec.nights);
