import { addDays, format } from "date-fns";
import BookingRequest from "../model/bookingRequestSchema";
import Day from "../model/daySchema";
import Payment from "../model/paymentSchema";
import PaymentPayer from "../model/paymentPayerSchema";
import { dayResolvers } from "../graphql/resolvers/day";
import { guestSignoff } from "../shared/generated/util/cleanerMessage";
import { addNights, houseToday, keyOf } from "./houseNights";
import { HeldGuest, HeldStay, payerKey, suggestFor } from "./paymentMatch";
import { SEND_UNTIL_HOUR, houseClock, textablePhone } from "./reminderPhone";

// Payments received: from the phone's text to a paid stay and the guest's
// final confirmation. Reading the text is util/paymentText, matching is
// util/paymentMatch; this is the trip to the database.

// A stay already over can still be unpaid; a year ahead covers every booking.
const BACK_NIGHTS = 60;
const AHEAD_NIGHTS = 400;
// A confirmation older than this is no longer news (as autoBookTexts).
const TEXT_WINDOW_MS = 24 * 60 * 60 * 1000;

const round = (n: number) => Math.round(n * 100) / 100;

/** Every guest with a held stay, and what each stay still costs them. */
export const loadHeldGuests = async (host: { _id: any; calendar?: any }, now = new Date()): Promise<HeldGuest[]> => {
  if (!host.calendar) return [];
  const today = houseToday(now);
  const days: any[] = await Day.find({
    calendar: host.calendar,
    date: { $gte: new Date(`${addNights(today, -BACK_NIGHTS)}T00:00:00Z`), $lt: new Date(`${addNights(today, AHEAD_NIGHTS)}T00:00:00Z`) },
    "bookings.reserved": true,
  })
    .populate("bookings.guest", "name phone")
    .populate("bookings.room", "name")
    .sort({ date: 1 })
    .lean();

  const guests = new Map<string, HeldGuest>();
  const seen = new Set<string>();
  const stayKey = new Map<string, HeldStay>();
  for (const day of days) {
    const key = keyOf(day.date);
    for (const b of day.bookings ?? []) {
      // Once per stay, on the night it starts: a stay is written on every night.
      if (!b.reserved || !b.guest || !b.room || !b.startDate || keyOf(b.startDate) !== key) continue;
      if (b.guest.name === "AirBnB") continue;
      const k = `${b.guest._id}|${b.room._id}|${key}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const last = b.endDate ? keyOf(b.endDate) : key;
      const nights = Math.max(1, Math.round((Date.parse(last) - Date.parse(key)) / 86_400_000) + 1);
      const fees = (b.fees ?? []).reduce((s: number, f: any) => s + (Number(f.amount) || 0), 0);
      const id = String(b.guest._id);
      const g: HeldGuest = guests.get(id) ?? { id, name: b.guest.name ?? "", phone: b.guest.phone ?? "", stays: [], partPaid: 0 };
      const stay = { id: String(b._id), room: b.room.name ?? "Room", start: key, nights, owed: round((Number(b.price) || 0) * nights + fees) };
      g.stays.push(stay);
      stayKey.set(k, stay);
      guests.set(id, g);
    }
  }
  if (guests.size === 0) return [];

  // Credit taken off when the server booked it is on the request, not on the
  // stay (util/autoBookRequest), and the guest was told the lower total.
  const credited: any[] = await BookingRequest.find({
    host: host._id,
    "autoBook.guest": { $in: [...guests.keys()] },
    "autoBook.creditUsed": { $gt: 0 },
    status: "confirmed",
  }).lean();
  for (const r of credited) {
    const stay = stayKey.get(`${r.autoBook.guest}|${r.room}|${keyOf(r.date)}`);
    if (stay) stay.owed = round(Math.max(0, stay.owed - Number(r.autoBook.creditUsed)));
  }

  const parts: any[] = await Payment.find({ host: host._id, status: "part" }).lean();
  for (const p of parts) {
    const g = guests.get(String(p.guest));
    if (g) g.partPaid = round(g.partPaid + p.amount);
  }
  return [...guests.values()];
};

export const loadPayers = async (hostId: any) =>
  new Map((await PaymentPayer.find({ host: hostId }).lean()).map((p: any) => [p.payer as string, String(p.guest)]));

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** The alert on the host's phone. */
export const paymentAlert = (p: { payer: string; amount: number; note: string }, guests: HeldGuest[], payers: Map<string, string>) => {
  const s = suggestFor(p, guests, payers);
  const g = s && guests.find((x) => x.id === s.guestId);
  const title = `${money(p.amount)} from ${p.payer || "a payment text"}`;
  if (!s || !g) return { title, body: "Open TiMag to say who it is from." };
  const stays = g.stays.filter((x) => s.stayIds.includes(x.id)).map((x) => `${x.room} ${format(new Date(`${x.start}T00:00:00`), "MMM d")}`);
  const who = s.why === "name" || s.why === "remembered" ? g.name : `Maybe ${g.name}`;
  return {
    title,
    body: s.fit === "exact" ? `${who}: pays for ${stays.join(", ")}. Tap to confirm.` : `${who}, but the amount does not match. Tap to look.`,
  };
};

const day = (key: string) => new Date(`${key}T00:00:00`);

/** The final confirmation. In the first confirmation's words for the stays. */
export const paidText = (o: {
  name: string;
  received: number;
  stays: HeldStay[];
  sender?: string;
  now: Date;
}): string => {
  const year = Number(houseToday(o.now).slice(0, 4));
  const on = (d: Date) => format(d, d.getFullYear() !== year ? "MMM d, yyyy" : "MMM d");
  const lines = [...o.stays]
    .sort((a, z) => a.start.localeCompare(z.start))
    .map((s) => {
      const from = day(s.start);
      const to = addDays(from, s.nights);
      return `* ${format(from, "EEE")} to ${format(to, "EEE")} morning, ${on(from)} - ${on(to)} morning, ${s.nights} night${s.nights === 1 ? "" : "s"}, ${s.room}`;
    });
  const left = round(o.stays.reduce((s, x) => s + x.owed, 0) - o.received);
  // Promised only when the phone will really do it: reminders go out the day
  // before arrival, until SEND_UNTIL_HOUR (util/reminderPhone).
  const clock = houseClock(o.now);
  const reminded = o.stays.every((s) => s.start > clock.tomorrow || (s.start === clock.tomorrow && clock.hour < SEND_UNTIL_HOUR));
  return [
    `Hi ${o.name},`,
    `Thank you, I received your payment of ${money(o.received)}. You're all confirmed:`,
    ...lines,
    ...(left > 0 ? [`Still to pay = ${money(left)}`] : []),
    ...(reminded ? ["", "I'll text you the check-in details the day before you arrive."] : []),
    "",
    guestSignoff(o.sender),
  ].join("\n");
};

export class PaymentError extends Error {}

/** The host's tap: marks the stays paid, remembers the payer, queues the text. */
export const confirmPayment = async (
  host: { _id: any; calendar?: any; name?: string },
  paymentId: string,
  o: { guestId: string; stayIds: string[]; textGuest: boolean; sender?: string },
  now = new Date(),
) => {
  const guest = (await loadHeldGuests(host, now)).find((g) => g.id === o.guestId);
  const stays = guest?.stays.filter((s) => o.stayIds.includes(s.id)) ?? [];
  if (!guest || stays.length === 0 || stays.length !== new Set(o.stayIds).size)
    throw new PaymentError("Those stays are not on hold any more. Refresh and look again.");

  // Claimed first, so two taps (or two phones) cannot confirm it twice.
  const claimed: any = await Payment.findOneAndUpdate(
    { _id: paymentId, host: host._id, status: "new" },
    { $set: { status: "confirming" } },
    { new: true },
  );
  if (!claimed) throw new PaymentError("This payment was already handled.");
  try {
    for (const s of stays) await dayResolvers.Mutation.setBookingReserved(null, { _id: s.id, reserved: false });
  } catch (error) {
    // Some stays may be paid already; the payment goes back on the list so the
    // host sees it, rather than being stuck half done.
    await Payment.updateOne({ _id: claimed._id }, { $set: { status: "new" } });
    throw error;
  }
  const phone = textablePhone(guest.phone);
  const message = paidText({ name: guest.name, received: round(claimed.amount + guest.partPaid), stays, sender: o.sender || host.name, now });
  await Payment.updateMany({ host: host._id, guest: guest.id, status: "part" }, { $set: { status: "confirmed", confirmedAt: now } });
  await Payment.updateOne(
    { _id: claimed._id },
    { $set: { status: "confirmed", guest: guest.id, confirmedAt: now, ...(o.textGuest && phone ? { phone, message } : {}) } },
  );
  await rememberPayer(host._id, claimed.payer, guest.id);
  return { message, willText: o.textGuest && !!phone };
};

export const rememberPayer = async (hostId: any, payer: string, guestId: string) => {
  const key = payerKey(payer);
  if (!key) return;
  await PaymentPayer.updateOne({ host: hostId, payer: key }, { $set: { guest: guestId } }, { upsert: true });
};

/** The next final confirmation for the phone to text, claimed, or null. */
export const nextPaidText = async (hostId: any, now: Date) => {
  const p: any = await Payment.findOneAndUpdate(
    { host: hostId, status: "confirmed", message: { $ne: "" }, textedAt: null, confirmedAt: { $gte: new Date(now.getTime() - TEXT_WINDOW_MS) } },
    { $set: { textedAt: now } },
    { sort: { confirmedAt: 1 }, new: true },
  ).lean();
  return p ? { phone: p.phone as string, message: p.message as string, left: 0 } : null;
};
