import { addDays, format } from "date-fns";
import BookingRequest from "../model/bookingRequestSchema";
import Day from "../model/daySchema";
import Guest from "../model/guestSchema";
import Room from "../model/roomSchema";
import Payment from "../model/paymentSchema";
import PaymentPayer from "../model/paymentPayerSchema";
import { dayResolvers } from "../graphql/resolvers/day";
import { guestSignoff } from "../shared/generated/util/cleanerMessage";
import { addNights, houseToday, keyOf } from "./houseNights";
import { loyaltyFee } from "../shared/generated/util/loyaltyDiscount";
import { redirectHost } from "./hostRedirect";
import { HeldGuest, HeldStay, KnownStay, payerKey, readPayment } from "./paymentMatch";
import { SEND_UNTIL_HOUR, houseClock, textablePhone } from "./reminderPhone";
import { phoneKey } from "./usPhone";

// Payments received: from the phone's text to a paid stay and the guest's
// final confirmation. Reading the text is util/paymentText, matching is
// util/paymentMatch; this is the trip to the database.

// A stay already over can still be unpaid; a year ahead covers every booking.
const BACK_NIGHTS = 60;
const AHEAD_NIGHTS = 400;
// A stay marked paid before its money came: only recent ones are worth naming.
const PAID_BACK_NIGHTS = 14;
// A confirmation older than this is no longer news (as autoBookTexts).
const TEXT_WINDOW_MS = 24 * 60 * 60 * 1000;

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Each stay once, on the night it starts (a stay is written on every night),
 * priced as the guest was told it. AirBnB's own stays are left out: AirBnB
 * pays for those, never the guest.
 */
const staysStarting = (days: any[], want: (b: any) => boolean) => {
  const out: { key: string; guest: any; stay: HeldStay }[] = [];
  const seen = new Set<string>();
  for (const day of days) {
    const start = keyOf(day.date);
    for (const b of day.bookings ?? []) {
      if (!want(b) || !b.guest || !b.room || !b.startDate || keyOf(b.startDate) !== start) continue;
      if (b.guest.name === "AirBnB") continue;
      const key = `${b.guest._id}|${b.room._id}|${start}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const last = b.endDate ? keyOf(b.endDate) : start;
      const nights = Math.max(1, Math.round((Date.parse(last) - Date.parse(start)) / 86_400_000) + 1);
      const fees = (b.fees ?? []).reduce((s: number, f: any) => s + (Number(f.amount) || 0), 0);
      out.push({ key, guest: b.guest, stay: { id: String(b._id), room: b.room.name ?? "Room", start, nights, owed: round((Number(b.price) || 0) * nights + fees) } });
    }
  }
  return out;
};

/** Every guest with a held stay, and what each stay still costs them. */
export const loadHeldGuests = async (host: { _id: any; calendar?: any }, now = new Date()): Promise<HeldGuest[]> => {
  if (!host.calendar) return [];
  const today = houseToday(now);
  const days: any[] = await Day.find({
    calendar: host.calendar,
    date: { $gte: new Date(`${addNights(today, -BACK_NIGHTS)}T00:00:00Z`), $lt: new Date(`${addNights(today, AHEAD_NIGHTS)}T00:00:00Z`) },
    "bookings.reserved": true,
  })
    .populate("bookings.guest", "name alias phone")
    .populate("bookings.room", "name")
    .sort({ date: 1 })
    .lean();

  const guests = new Map<string, HeldGuest>();
  const stayKey = new Map<string, HeldStay>();
  for (const { key, guest, stay } of staysStarting(days, (b) => b.reserved)) {
    const id = String(guest._id);
    const g: HeldGuest = guests.get(id) ?? { id, name: guest.name ?? "", alias: guest.alias ?? "", phone: guest.phone ?? "", stays: [], partPaid: 0 };
    g.stays.push(stay);
    stayKey.set(key, stay);
    guests.set(id, g);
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

/**
 * What a payer may be paying for that is not on hold (util/paymentMatch,
 * KnownStay). Rostam's $360 arrived for his request and TiMag only asked who
 * he was (host, 2026-12-24): a request the server could not book by itself
 * (util/autoBookRequest) is on no calendar, so nothing here knew his name.
 *
 * To be named only. Nothing on this list can be marked paid from a payment.
 */
export const loadKnownStays = async (host: { _id: any; calendar?: any }, now = new Date()): Promise<KnownStay[]> => {
  const today = houseToday(now);
  const [requests, rooms, days]: [any[], any[], any[]] = await Promise.all([
    BookingRequest.find({
      host: host._id,
      status: { $in: ["pending", "reserved"] },
      duration: { $gte: 1 }, // 0 nights is a wish-list request
      date: { $gte: new Date(`${today}T00:00:00Z`) },
    }).lean(),
    Room.find({ host: host._id }).select("name price").lean(),
    host.calendar
      ? Day.find({
          calendar: host.calendar,
          date: { $gte: new Date(`${addNights(today, -PAID_BACK_NIGHTS)}T00:00:00Z`), $lt: new Date(`${addNights(today, AHEAD_NIGHTS)}T00:00:00Z`) },
          // One booking that is not held: `"bookings.reserved": { $ne: true }`
          // would skip a night because ANOTHER room on it is.
          bookings: { $elemMatch: { reserved: { $ne: true } } },
        })
          .populate("bookings.guest", "name alias")
          .populate("bookings.room", "name")
          .sort({ date: 1 })
          .lean()
      : Promise.resolve([]),
  ]);

  const paid = staysStarting(days, (b) => !b.reserved).map(
    ({ guest, stay }): KnownStay => ({
      kind: "paid", guestId: String(guest._id), name: guest.name ?? "", alias: guest.alias ?? "",
      room: stay.room, start: stay.start, nights: stay.nights, total: stay.owed,
    }),
  );
  if (requests.length === 0) return paid;

  // Found by phone, as the booking will find them, so the total is at their rate.
  const byPhone = new Map(
    (await Guest.find({ host: redirectHost(String(host._id)) }).select("name alias phone pricing loyaltyDiscountPerNight").lean()).map(
      (g: any) => [phoneKey(g.phone), g] as const,
    ),
  );
  const asked = requests.map((r): KnownStay => {
    const g: any = byPhone.get(phoneKey(r.guestPhone));
    const room = rooms.find((x) => String(x._id) === String(r.room));
    // A $0 rate is family's, and stays $0.
    const rate = Number(g?.pricing?.find((x: any) => String(x.room) === String(r.room))?.price ?? room?.price ?? 0);
    const off = loyaltyFee(Number(g?.loyaltyDiscountPerNight) || 0, r.duration)?.amount ?? 0;
    return {
      kind: "request", guestId: g ? String(g._id) : "", name: r.guestName, alias: g?.name ?? "",
      room: room?.name ?? "Room", start: keyOf(r.date), nights: r.duration, total: round(rate * r.duration + off),
    };
  });
  return [...asked, ...paid];
};

export const loadPayers = async (hostId: any) =>
  new Map((await PaymentPayer.find({ host: hostId }).lean()).map((p: any) => [p.payer as string, String(p.guest)]));

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** The alert on the host's phone. */
export const paymentAlert = (p: { payer: string; amount: number; note: string }, guests: HeldGuest[], payers: Map<string, string>, known: KnownStay[] = []) => {
  const { suggestion: s, known: theirs } = readPayment(p, guests, payers, known);
  const g = s && guests.find((x) => x.id === s.guestId);
  const title = `${money(p.amount)} from ${p.payer || "a payment text"}`;
  if (!s || !g) {
    const k = theirs[0];
    if (!k) return { title, body: "Open TiMag to say who it is from." };
    const stay = `${k.room} ${format(new Date(`${k.start}T00:00:00`), "MMM d")}`;
    return {
      title,
      body: k.kind === "request" ? `Maybe for ${k.name}'s request, ${stay}. Answer it first.` : `Maybe ${k.name}, but ${stay} is already marked paid. Tap to look.`,
    };
  }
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
