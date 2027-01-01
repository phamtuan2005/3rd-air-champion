import { addDays, format } from "date-fns";
import BookingRequest from "../model/bookingRequestSchema";
import Day from "../model/daySchema";
import Guest from "../model/guestSchema";
import LastMinuteDeal from "../model/lastMinuteDealSchema";
import Room from "../model/roomSchema";
import Payment from "../model/paymentSchema";
import PaymentPayer from "../model/paymentPayerSchema";
import { dayResolvers } from "../graphql/resolvers/day";
import { guestSignoff } from "../shared/generated/util/cleanerMessage";
import { addNights, houseToday, keyOf } from "./houseNights";
import { requestPrice } from "../shared/generated/util/requestPrice";
import { redirectHost } from "./hostRedirect";
import { AskedFor, HandMarked, HeldGuest, HeldStay, KnownStay, nameFit, payable, payerKey, readPayment } from "./paymentMatch";
import { AIRBNB_PAYOUT, PaymentText, PhoneMessage, paymentDedupeKey } from "./paymentText";
import { SEND_UNTIL_HOUR, houseClock, textablePhone } from "./reminderPhone";
import { phoneKey } from "./usPhone";

// Payments received: from the phone's text to a paid stay and the guest's
// final confirmation. Reading the text is util/paymentText, matching is
// util/paymentMatch; this is the trip to the database.

// A stay already over can still be unpaid; a year ahead covers every booking.
const BACK_NIGHTS = 60;
const AHEAD_NIGHTS = 400;
// A request older than this is no longer what today's money is for.
const ASKED_BACK_DAYS = 60;
// A stay marked paid before its money came: only recent ones are worth naming.
const PAID_BACK_NIGHTS = 14;
// A confirmation older than this is no longer news (as autoBookTexts).
const TEXT_WINDOW_MS = 24 * 60 * 60 * 1000;
// How long after the host's own tap a bank text can still be that money.
const HAND_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Each stay once, on the night it starts (a stay is written on every night),
 * priced as the guest was told it. AirBnB's own stays are left out: AirBnB
 * pays for those, never the guest.
 */
const staysStarting = (days: any[], want: (b: any) => boolean) => {
  const out: { key: string; guest: any; held: boolean; stay: HeldStay }[] = [];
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
      out.push({ key, guest: b.guest, held: !!b.reserved, stay: { id: String(b._id), room: b.room.name ?? "Room", start, nights, owed: round((Number(b.price) || 0) * nights + fees), payBy: b.expectedPayDate || "" } });
    }
  }
  return out;
};

// Credit taken off when the server booked it is on the request, not on the
// stay (util/autoBookRequest), and the guest was told the lower total.
const takeOffCredit = async (hostId: any, guestIds: string[], stayKey: Map<string, HeldStay>) => {
  const credited: any[] = await BookingRequest.find({
    host: hostId,
    "autoBook.guest": { $in: guestIds },
    "autoBook.creditUsed": { $gt: 0 },
    status: "confirmed",
  }).lean();
  for (const r of credited) {
    const stay = stayKey.get(`${r.autoBook.guest}|${r.room}|${keyOf(r.date)}`);
    if (!stay) continue;
    const before = stay.owed;
    stay.owed = round(Math.max(0, before - Number(r.autoBook.creditUsed)));
    stay.credit = round((stay.credit ?? 0) + before - stay.owed);
  }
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

  await takeOffCredit(host._id, [...guests.keys()], stayKey);

  const parts: any[] = await Payment.find({ host: host._id, status: "part" }).lean();
  for (const p of parts) {
    const g = guests.get(String(p.guest));
    if (g) g.partPaid = round(g.partPaid + p.amount);
  }
  return [...guests.values()];
};

/**
 * What TiMag's Requests shows, for matching a payment to it, and the stays
 * already marked paid. Rostam asked for six Mondays, $360, was accepted, paid
 * ten minutes later, and TiMag asked who he was (host, 2026-12-24): only stays
 * on hold were ever looked at, never the request with his name and his total.
 */
export const loadAsked = async (host: { _id: any; calendar?: any }, now = new Date()): Promise<{ asked: AskedFor[]; paid: KnownStay[] }> => {
  const today = houseToday(now);
  const [requests, rooms, people, days, deals]: [any[], any[], any[], any[], any[]] = await Promise.all([
    BookingRequest.find({
      host: host._id,
      duration: { $gte: 1 }, // 0 nights is a wish-list request
      $or: [
        { status: { $in: ["pending", "reserved"] }, date: { $gte: new Date(`${today}T00:00:00Z`) } },
        { status: "confirmed", createdAt: { $gte: new Date(now.getTime() - ASKED_BACK_DAYS * 24 * 60 * 60 * 1000) } },
      ],
    }).sort({ date: 1 }).lean(),
    Room.find({ host: host._id }).select("name price peakPrice").lean(),
    Guest.find({ host: redirectHost(String(host._id)) }).select("name alias phone pricing loyaltyDiscountPerNight").lean(),
    host.calendar
      ? Day.find({
          calendar: host.calendar,
          date: { $gte: new Date(`${addNights(today, -BACK_NIGHTS)}T00:00:00Z`), $lt: new Date(`${addNights(today, AHEAD_NIGHTS)}T00:00:00Z`) },
          "bookings.0": { $exists: true },
        })
          .select("date bookings._id bookings.guest bookings.room bookings.startDate bookings.endDate bookings.price bookings.fees bookings.reserved")
          .populate("bookings.guest", "name alias phone")
          .populate("bookings.room", "name")
          .sort({ date: 1 })
          .lean()
      : Promise.resolve([]),
    LastMinuteDeal.find({ host: host._id, night: { $gte: today } }).lean(),
  ]);
  const booked = staysStarting(days, () => true);
  await takeOffCredit(host._id, [...new Set(booked.map((b) => String(b.guest._id)))], new Map(booked.map((b) => [b.key, b.stay])));

  const since = addNights(today, -PAID_BACK_NIGHTS);
  const paid = booked
    .filter((b) => !b.held && b.stay.start >= since)
    .map(({ guest, stay }): KnownStay => ({
      kind: "paid", guestId: String(guest._id), name: guest.name ?? "", alias: guest.alias ?? "",
      room: stay.room, start: stay.start, nights: stay.nights, total: stay.owed,
    }));
  if (requests.length === 0) return { asked: [], paid };

  // Found by phone, as the booking finds them, so the total is at their rate.
  const byPhone = new Map(people.map((g) => [phoneKey(g.phone), g] as const));
  const byId = new Map(people.map((g) => [String(g._id), g] as const));
  const money: any[] = await Payment.find({ host: host._id, status: { $in: ["part", "confirmed"] }, guest: { $ne: null } })
    .select("guest amount status confirmedAt")
    .lean();

  // One card per phone and day sent, as the Requests screen groups them, so
  // the total here is the total the host reads there.
  const cards = new Map<string, { asked: AskedFor; at: number }>();
  for (const r of requests) {
    const g: any = byId.get(String(r.autoBook?.guest ?? "")) ?? byPhone.get(phoneKey(r.guestPhone));
    const id = g ? String(g._id) : "";
    const start = keyOf(r.date);
    const room = rooms.find((x) => String(x._id) === String(r.room));
    let stay: AskedFor["stays"][number] | undefined;
    if (r.status === "confirmed") {
      // In the room asked for, or the one the host moved them to.
      const there = booked.filter((b) => String(b.guest._id) === id && b.stay.start === start);
      const b = there.find((x) => String(x.guest._id) + "|" + String(r.room) + "|" + start === x.key) ?? (there.length === 1 ? there[0] : undefined);
      // Accepted, then taken off the calendar: nothing to pay for, and the
      // Requests screen leaves it out of the total too.
      if (!b) continue;
      stay = { ...b.stay, ...(b.held ? {} : { paid: true }) };
    } else {
      // What booking it will charge, as the To Do prices it (util/openRequests).
      // It was the room's Fri–Sun rate for every night, so the Mon–Thu total a
      // guest was quoted and paid did not fit their own request.
      const setOn = new Map(deals.filter((d) => String(d.room) === String(r.room)).map((d) => [d.night as string, Number(d.price)] as const));
      const owed = requestPrice({
        room: room ?? {}, start, nights: r.duration, setOn: (n) => setOn.get(n),
        ownRate: g?.pricing?.find((x: any) => String(x.room) === String(r.room))?.price,
        loyaltyPerNight: g?.loyaltyDiscountPerNight,
      });
      stay = { id: "", room: room?.name ?? "Room", start, nights: r.duration, owed, open: true };
    }
    const key = `${phoneKey(r.guestPhone)}|${keyOf(r.createdAt)}`;
    const at = new Date(r.createdAt).getTime();
    const card: { asked: AskedFor; at: number } = cards.get(key) ?? {
      asked: {
        guestId: id, name: g?.name ?? r.guestName, alias: g?.alias ?? "", asked: r.guestName, phone: g?.phone ?? r.guestPhone,
        partPaid: round(money.filter((m) => m.status === "part" && String(m.guest) === id).reduce((s, m) => s + m.amount, 0)),
        settled: false, stays: [],
      },
      at,
    };
    card.at = Math.min(card.at, at);
    if (stay.open || !card.asked.stays.some((x) => x.id === stay!.id)) card.asked.stays.push(stay);
    cards.set(key, card);
  }
  return {
    asked: [...cards.values()].map(({ asked, at }) => ({
      ...asked,
      settled: money.some((m) => m.status === "confirmed" && String(m.guest) === asked.guestId && m.confirmedAt && new Date(m.confirmedAt).getTime() >= at),
    })),
    paid,
  };
};

/**
 * The held guests, plus the stays of requests that were accepted without a
 * hold and whose money has not come. `only` keeps the plain list plain: every
 * accepted stay of two months would bury the few names the host picks from.
 */
export const withAsked = (guests: HeldGuest[], asked: AskedFor[], only?: Set<string>): HeldGuest[] => {
  const all = new Map<string, HeldGuest>(guests.map((g): [string, HeldGuest] => [g.id, { ...g, stays: [...g.stays] }]));
  for (const r of asked) {
    if (!r.guestId || !payable(r)) continue;
    for (const s of r.stays) {
      if (!s.paid || (only && !only.has(s.id))) continue;
      const g = all.get(r.guestId) ?? { id: r.guestId, name: r.name, alias: r.alias, phone: r.phone, stays: [], partPaid: r.partPaid };
      if (!g.stays.some((x) => x.id === s.id)) g.stays.push(s);
      all.set(r.guestId, g);
    }
  }
  return [...all.values()];
};

export const loadPayers = async (hostId: any) =>
  new Map((await PaymentPayer.find({ host: hostId }).lean()).map((p: any) => [p.payer as string, String(p.guest)]));

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** The alert on the host's phone. */
export const paymentAlert = (p: { payer: string; amount: number; note: string }, guests: HeldGuest[], payers: Map<string, string>, asked: AskedFor[] = [], paid: KnownStay[] = []) => {
  const { suggestion: s, known: theirs } = readPayment(p, guests, payers, asked, paid);
  const g = s && withAsked(guests, asked).find((x) => x.id === s.guestId);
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
  const who = s.why === "name" || s.why === "remembered" || s.why === "request" ? g.name : `Maybe ${g.name}`;
  return {
    title,
    body: s.fit === "exact" ? `${who}: pays for ${stays.join(", ")}. Tap to confirm.` : `${who}, but the amount does not match. Tap to look.`,
  };
};

const day = (key: string) => new Date(`${key}T00:00:00`);

/** The final confirmation. In the first confirmation's words for the stays. */
/** A stay as the guest's texts write it: "* Sun to Tue morning, Jan 10 - Jan 12 morning, 2 nights, Chill". */
export const stayLines = (stays: { start: string; nights: number; room: string }[], now: Date): string[] => {
  const year = Number(houseToday(now).slice(0, 4));
  const on = (d: Date) => format(d, d.getFullYear() !== year ? "MMM d, yyyy" : "MMM d");
  return [...stays]
    .sort((a, z) => a.start.localeCompare(z.start))
    .map((s) => {
      const from = day(s.start);
      const to = addDays(from, s.nights);
      return `* ${format(from, "EEE")} to ${format(to, "EEE")} morning, ${on(from)} - ${on(to)} morning, ${s.nights} night${s.nights === 1 ? "" : "s"}, ${s.room}`;
    });
};

export const paidText = (o: {
  name: string;
  received: number;
  stays: HeldStay[];
  sender?: string;
  now: Date;
}): string => {
  const lines = stayLines(o.stays, o.now);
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

/** Payments the host marked received by hand lately, for paymentMatch's markedFor. */
export const loadHandMarked = async (hostId: any, now = new Date()): Promise<HandMarked[]> => {
  const rows: any[] = await Payment.find({ host: hostId, byHand: true, status: "confirmed", confirmedAt: { $gte: new Date(now.getTime() - HAND_WINDOW_MS) } })
    .populate("guest", "name alias")
    .sort({ confirmedAt: -1 })
    .lean();
  return rows.filter((r) => r.guest).map((r) => ({ guestId: String(r.guest._id), name: r.guest.name ?? "", alias: r.guest.alias ?? "", amount: r.amount }));
};

// One confirmation at a time. A bank text and the host's tap for the same
// stays are two different payments, so claiming the payment does not stop the
// second: both would find the stays on hold, and the guest would be texted
// twice. One server process, as in autoBookRequest, so a promise is enough.
const queue = () => {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(run: () => Promise<T>): Promise<T> => {
    const next = last.then(run);
    last = next.catch(() => {});
    return next;
  };
};
const oneAtATime = queue();

// ── one payment, however it is heard ────────────────────────────────────────
//
// The bank may say it twice, by text and in its app (host, 2026-12-24), and a
// guest may really pay the same amount twice. So one text and one app alert
// make one payment, and a second text, or a second app alert, makes another.
// Counting a payment twice is worse than it looks: the copy could mark a
// second stay of the same price paid, all by itself.

/** The same words from the same place this soon are the phone repeating itself. Nobody sends money twice this fast. */
export const REPEAT_MS = 30 * 1000;
/** A text can trail the app's alert, or the other way round, when the phone has no signal. */
export const BOTH_WAYS_MS = 2 * 60 * 60 * 1000;

// Text and app arrive within the same second: both would look, find nothing,
// and each write a payment.
const oneArrival = queue();

/**
 * Writes a payment down, once. `isNew` is false when TiMag had it already;
 * true also when the second message names the payer the first could not.
 */
export const recordPayment = (
  hostId: any,
  message: PhoneMessage & { payment: PaymentText },
  now: Date,
  at = "",
): Promise<{ id: string; isNew: boolean; recheck?: boolean }> =>
  oneArrival(async () => {
    const { from, fromBank, fromVenmo, notVenmos, payment, text } = message;
    const key = paymentDedupeKey(text, at);
    const repeat: any = await Payment.findOne({
      host: hostId,
      heard: { $elemMatch: { from, key, ...(at ? {} : { at: { $gte: new Date(now.getTime() - REPEAT_MS) } }) } },
    }).select("_id").lean();
    if (repeat) return { id: String(repeat._id), isNew: false };

    const heard = { from, key, at: now };
    const kind = payment.kind ?? "guest";
    // Only the bank says a thing twice. A text that is not the bank's is other
    // money, or no money: it must not stand in for the bank's alert.
    const near: any[] = !fromBank ? [] : await Payment.find({
      host: hostId,
      kind,
      fromBank: true,
      amount: payment.amount,
      "heard.from": { $ne: from },
      heard: { $elemMatch: { at: { $gte: new Date(now.getTime() - BOTH_WAYS_MS) } } },
    }).sort({ createdAt: 1 }).lean();
    const twin =
      near.find((p) => payerKey(p.payer) === payerKey(payment.payer)) ??
      near.find((p) => kind === "deposit" || !p.payer || !payment.payer || nameFit(p.payer, payment.payer) > 0);
    if (twin) {
      const named = !twin.payer && !!payment.payer;
      const done = await Payment.findOneAndUpdate(
        { _id: twin._id, status: "new" },
        { $push: { heard }, $set: { ...(named ? { payer: payment.payer, text } : {}), ...(!twin.note && payment.note ? { note: payment.note } : {}) } },
      );
      // Handled in the meantime: only noted, so a third message is not taken for it.
      if (!done) await Payment.updateOne({ _id: twin._id }, { $push: { heard } });
      // `recheck`: the bank's second word on a payment that still waits. The
      // stay may have gone on hold since, or this one carries the note that
      // says which stay, so it is looked at again; the host is told only if
      // that confirms it (route/reminderPhoneRoute).
      return { id: String(twin._id), isNew: !!done && named, recheck: !!done && !named };
    }
    try {
      const made: any = await Payment.create({
        ...payment, host: hostId, kind, fromBank, fromVenmo, waits: notVenmos ? NOT_VENMOS : "", text: text.slice(0, 500), heard: [heard],
        dedupeKey: paymentDedupeKey(text, at || `${from} ${now.toISOString()}`),
      });
      return { id: String(made._id), isNew: true };
    } catch (error: any) {
      if (error?.code === 11000) return { id: "", isNew: false };
      throw error;
    }
  });

/** Said on the card and in the alert: somebody may be faking a payment. */
export const NOT_VENMOS = "It is worded like Venmo's, but it came from another number. Check Venmo first.";

/** The alert for a direct deposit: news, nothing to do. */
export const depositAlert = (p: PaymentText) =>
  p.payer === AIRBNB_PAYOUT
    ? { title: `${money(p.amount)} from Airbnb`, body: "Airbnb's payout arrived. No guest to match." }
    : { title: `${money(p.amount)} direct deposit`, body: "It arrived in your bank. No guest to match." };

interface Confirming {
  guestId: string;
  stayIds: string[];
  textGuest: boolean;
  sender?: string;
}

/** The host's tap: marks the stays paid, remembers the payer, queues the text. */
export const confirmPayment = (host: { _id: any; calendar?: any; name?: string }, paymentId: string, o: Confirming, now = new Date()) =>
  oneAtATime(() => confirmIt(host, paymentId, o, now));

/**
 * The same, for money the bank said nothing about: the host knows it came. If
 * a bank text for exactly these stays IS waiting, that payment is confirmed,
 * so it does not stay on the list asking who it is from.
 */
export const confirmByHand = (host: { _id: any; calendar?: any; name?: string }, o: Omit<Confirming, "textGuest">, now = new Date()) =>
  oneAtATime(async () => {
    const [guests, payers, waiting]: [HeldGuest[], Map<string, string>, any[]] = await Promise.all([
      loadHeldGuests(host, now),
      loadPayers(host._id),
      Payment.find({ host: host._id, status: "new", kind: { $ne: "deposit" } }).sort({ createdAt: -1 }).limit(50).lean(),
    ]);
    const guest = guests.find((g) => g.id === o.guestId);
    const stays = guest?.stays.filter((s) => o.stayIds.includes(s.id)) ?? [];
    // On hold, every one of them: a second tap finds them paid and stops here.
    if (!guest || stays.length === 0 || stays.length !== o.stayIds.length)
      throw new PaymentError("Those stays are not on hold any more. Refresh and look again.");

    if (waiting.length > 0) {
      const { asked, paid } = await loadAsked(host, now);
      const theirs = waiting.find((p) => {
        const s = readPayment(p, guests, payers, asked, paid).suggestion;
        return s && s.guestId === guest.id && s.fit === "exact" && s.why !== "amount" && s.stayIds.length === stays.length && s.stayIds.every((id) => o.stayIds.includes(id));
      });
      if (theirs) return confirmIt(host, String(theirs._id), { ...o, textGuest: true }, now);
    }

    const amount = round(Math.max(0, stays.reduce((s, x) => s + x.owed, 0) - guest.partPaid));
    const made: any = await Payment.create({
      host: host._id, dedupeKey: `hand|${stays[0].id}|${now.getTime()}`, text: "Marked received in TiMag", amount, byHand: true,
    });
    try {
      return await confirmIt(host, String(made._id), { ...o, textGuest: true }, now);
    } catch (error) {
      // No bank text stands behind it, so it must not stay on the list as one.
      await Payment.deleteOne({ _id: made._id, status: "new" });
      throw error;
    }
  });

const confirmIt = async (host: { _id: any; calendar?: any; name?: string }, paymentId: string, o: Confirming, now: Date) => {
  const held = await loadHeldGuests(host, now);
  let guest = held.find((g) => g.id === o.guestId);
  let stays = guest?.stays.filter((s) => o.stayIds.includes(s.id)) ?? [];
  if (stays.length !== new Set(o.stayIds).size) {
    // Not all on hold: the stays of a request accepted without one count too.
    guest = withAsked(held, (await loadAsked(host, now)).asked).find((g) => g.id === o.guestId);
    stays = guest?.stays.filter((s) => o.stayIds.includes(s.id)) ?? [];
  }
  if (!guest || stays.length === 0 || stays.length !== new Set(o.stayIds).size)
    throw new PaymentError("Those stays are not on hold any more. Refresh and look again.");

  // Claimed first, so two taps (or two phones) cannot confirm it twice.
  const claimed: any = await Payment.findOneAndUpdate(
    { _id: paymentId, host: host._id, status: "new", kind: { $ne: "deposit" } },
    { $set: { status: "confirming" } },
    { new: true },
  );
  if (!claimed) throw new PaymentError("This payment was already handled.");
  try {
    for (const s of stays) if (!s.paid) await dayResolvers.Mutation.setBookingReserved(null, { _id: s.id, reserved: false });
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
