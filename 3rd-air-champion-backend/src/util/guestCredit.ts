import mongoose from "mongoose";
import Day from "../model/daySchema";
import Guest from "../model/guestSchema";
import { dayKey } from "./arrivingGuests";

// A guest's credit: money the house owes them (a room move, a refund), taken
// off their next stays by itself (host, 2026-12-05).
//
// The guest stores only how much credit was GIVEN. How much is USED is read
// off their stays: each stay that took some carries one "Credit" line in its
// per-stay fees, a negative amount, exactly like a loyalty discount — so every
// profit surface already counts it, and TiBook already shows it as money off.
// Left = given − used, worked out fresh every time. Unbook a stay and its
// credit line goes with it, so the money is back on the balance; Modify
// Booking carries the line to the new dates with the other fees, so it is not
// spent twice. A stored balance would need every one of those paths to
// remember to adjust it.

export const CREDIT_FEE_LABEL = "Credit";

const cents = (n: number) => Math.round(n * 100);

export interface StayForCredit {
  calendar: string;
  room: string;
  startKey: string; // yyyy-MM-dd of the first night
  startDate: Date;
  endDate: Date;
  nightsTotal: number; // what the nights earn, before fees
  fees: { label: string; amount: number }[]; // the stay's per-stay fees (start night)
}

const creditOn = (fees: StayForCredit["fees"]) =>
  fees.filter((f) => f.label === CREDIT_FEE_LABEL).reduce((s, f) => s - (Number(f.amount) || 0), 0);

// Every stay of one guest, once each, from the Day documents that carry it. A
// stay is written onto every night it covers: its money is the sum of its
// nights, its fees are read once, from the night it starts.
export const collectStays = (days: any[], guestId: string): StayForCredit[] => {
  const stays = new Map<string, StayForCredit & { nights: Set<string> }>();
  for (const day of days) {
    const key = dayKey(day.date);
    for (const b of day.bookings ?? []) {
      if (String(b.guest?._id ?? b.guest) !== guestId || !b.room || !b.startDate) continue;
      const startKey = dayKey(b.startDate);
      const id = `${b.room}|${startKey}`;
      const stay =
        stays.get(id) ??
        ({
          calendar: String(day.calendar),
          room: String(b.room),
          startKey,
          startDate: b.startDate,
          endDate: b.endDate ?? b.startDate,
          nightsTotal: 0,
          fees: [],
          nights: new Set<string>(),
        } as StayForCredit & { nights: Set<string> });
      // A night seen twice (the same stay written twice onto it) is earned once.
      if (!stay.nights.has(key)) {
        stay.nights.add(key);
        stay.nightsTotal += Number(b.price) || 0;
      }
      if (key === startKey) stay.fees = (b.fees ?? []).map((f: any) => ({ label: f.label, amount: f.amount }));
      stays.set(id, stay);
    }
  }
  return [...stays.values()].map(({ nights: _n, ...s }) => s);
};

export const creditUsed = (stays: StayForCredit[]) =>
  cents(stays.reduce((s, st) => s + creditOn(st.fees), 0)) / 100;

export const creditLeft = (granted: number, stays: StayForCredit[]) =>
  Math.max(0, cents(granted) - cents(creditUsed(stays))) / 100;

// Where the credit still to use goes: the guest's stays that have not started
// yet, earliest first — a held stay they are about to pay for, or the next one
// booked. Each takes as much as it can without going below $0; what is left
// waits for the next stay. A $0 stay (family) takes nothing. Returns the new
// fee list for each stay it changes.
export const planCredit = (
  granted: number,
  stays: StayForCredit[],
  todayKey: string,
): { stay: StayForCredit; fees: StayForCredit["fees"] }[] => {
  let left = cents(creditLeft(granted, stays));
  const out: { stay: StayForCredit; fees: StayForCredit["fees"] }[] = [];
  const upcoming = stays.filter((s) => s.startKey >= todayKey).sort((a, b) => a.startKey.localeCompare(b.startKey));
  for (const stay of upcoming) {
    if (left <= 0) break;
    const room = cents(stay.nightsTotal) + cents(stay.fees.reduce((s, f) => s + (Number(f.amount) || 0), 0));
    if (room <= 0) continue;
    const take = Math.min(left, room);
    const already = cents(creditOn(stay.fees));
    const others = stay.fees.filter((f) => f.label !== CREDIT_FEE_LABEL);
    out.push({ stay, fees: [...others, { label: CREDIT_FEE_LABEL, amount: -(already + take) / 100 }] });
    left -= take;
  }
  return out;
};

const loadStays = async (guestId: string) => {
  const days: any[] = await Day.find({ "bookings.guest": guestId }).select("calendar date bookings").lean();
  return collectStays(days, guestId);
};

// The guest's credit as the apps show it.
export const guestCreditSummary = async (guestId: string) => {
  const guest: any = await Guest.findById(guestId).select("name creditGranted creditNote").lean();
  if (!guest) return null;
  const granted = Number(guest.creditGranted) || 0;
  const stays = granted > 0 ? await loadStays(guestId) : [];
  return {
    granted,
    used: creditUsed(stays),
    left: creditLeft(granted, stays),
    note: String(guest.creditNote ?? ""),
  };
};

// Put whatever credit is left onto the guest's coming stays. Safe to call any
// time — after credit is given, after a booking is made: with nothing left, or
// nothing upcoming, it does nothing. Never on the AirBnB placeholder guest,
// whose stays belong to many different people.
export const applyGuestCredit = async (guestId: string) => {
  const guest: any = await Guest.findById(guestId).select("name creditGranted").lean();
  if (!guest || guest.name === "AirBnB") return;
  const granted = Number(guest.creditGranted) || 0;
  if (granted <= 0) return;
  const plan = planCredit(granted, await loadStays(guestId), dayKey(new Date()));
  for (const { stay, fees } of plan) {
    await Day.updateMany(
      {
        calendar: stay.calendar,
        date: { $gte: stay.startDate, $lte: stay.endDate },
        "bookings.guest": guestId,
        "bookings.room": stay.room,
      },
      { $set: { "bookings.$[matchingBooking].fees": fees } },
      {
        arrayFilters: [
          {
            "matchingBooking.guest": guest._id,
            "matchingBooking.room": new mongoose.Types.ObjectId(stay.room),
            "matchingBooking.startDate": stay.startDate,
          },
        ],
        runValidators: true,
      },
    );
  }
};
