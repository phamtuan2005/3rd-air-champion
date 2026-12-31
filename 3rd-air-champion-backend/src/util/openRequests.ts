import { format } from "date-fns";
import BookingRequest from "../model/bookingRequestSchema";
import Guest from "../model/guestSchema";
import LastMinuteDeal from "../model/lastMinuteDealSchema";
import Room from "../model/roomSchema";
import { loyaltyFee, usualNightly } from "../shared/generated/util/loyaltyDiscount";
import { nightlyRate } from "../shared/generated/util/airbnbPrice";
import { autoBookRequest } from "./autoBookRequest";
import { unusedCredit } from "./guestCredit";
import { redirectHost } from "./hostRedirect";
import { addNights, houseToday, keyOf, loadHouseNights } from "./houseNights";
import { dealNights } from "./lastMinuteDeal";
import { AskedFor, HeldGuest } from "./paymentMatch";
import { PaymentError, confirmByHand, confirmPayment, loadHeldGuests, stayLines } from "./payments";
import OutgoingText from "../model/outgoingTextSchema";
import { guestSignoff } from "../shared/generated/util/cleanerMessage";
import { textablePhone } from "./reminderPhone";
import { phoneKey } from "./usPhone";

// The requests still open, for TiMag's To Do (host, 2026-12-24: "I want to have
// the pending request appear to ToDo", "And it should have a button payment
// received", "when I tap, the bookings are confirmed and text message send
// right the way to the guest").
//
// Open is one of two things. Since 2026-12-17 the server books most requests
// the moment they arrive, on HOLD, so what they wait for is the money
// ("payment"). The few it could not book still wait for the host ("answer").

/** A stay already over can still be unpaid, as in util/payments. */
const BACK_NIGHTS = 60;

export interface OpenStay {
  /** The booking on hold; "" for a request nobody has answered. */
  id: string;
  room: string;
  color?: string;
  start: string; // yyyy-MM-dd
  /** 0 is a wish-list request: nothing to book or pay for. */
  nights: number;
  guests: number;
  owed: number;
  /** The day the guest said they would pay by, or "". */
  payBy?: string;
}
export interface OpenRequest {
  /** The first request in it: enough to find it again on the tap. */
  id: string;
  waitsFor: "answer" | "payment";
  name: string;
  /** False: no number the phone can text. */
  hasPhone: boolean;
  /** When the guest sent it. */
  sentAt: Date;
  stays: OpenStay[];
  /** What the guest still pays: credit and earlier part payments taken off. */
  total: number;
  /** The soonest day the guest promised to pay by, yyyy-MM-dd, or "" (host, 2026-12-24). */
  payBy: string;
  /** When the host last tapped "Text reminder", or null. */
  remindedAt: Date | null;
}
type Found = OpenRequest & { guestId: string; requests: any[]; phone: string; alias: string; asked: string };

const round = (n: number) => Math.round(n * 100) / 100;

const findOpen = async (host: { _id: any; calendar?: any }, now: Date): Promise<Found[]> => {
  const today = houseToday(now);
  const [requests, held, rooms, people, deals]: [any[], HeldGuest[], any[], any[], any[]] = await Promise.all([
    BookingRequest.find({
      host: host._id,
      $or: [{ status: "pending" }, { status: "confirmed", date: { $gte: new Date(`${addNights(today, -BACK_NIGHTS)}T00:00:00Z`) } }],
    }).sort({ createdAt: 1, _id: 1 }).lean(),
    loadHeldGuests(host, now),
    Room.find({ host: host._id }).select("name price peakPrice color").lean(),
    Guest.find({ host: redirectHost(String(host._id)) }).select("name alias phone pricing loyaltyDiscountPerNight credits").lean(),
    LastMinuteDeal.find({ host: host._id, night: { $in: dealNights(today) } }).lean(),
  ]);
  const roomOf = new Map(rooms.map((r) => [String(r._id), r] as const));
  const byPhone = new Map(people.map((g) => [phoneKey(g.phone), g] as const));
  const byId = new Map(people.map((g) => [String(g._id), g] as const));

  const cards = new Map<string, Found>();
  for (const r of requests) {
    const g: any = byId.get(String(r.autoBook?.guest ?? "")) ?? byPhone.get(phoneKey(r.guestPhone));
    const guestId = g ? String(g._id) : "";
    const start = keyOf(r.date);
    const room = roomOf.get(String(r.room));
    const pending = r.status === "pending";
    let stay: OpenStay;
    if (pending) {
      // Priced as booking it will price it (util/autoBookRequest): the guest's
      // rate or the room's, a deal night at the deal where that is less than
      // they normally pay, loyalty off the rest. A $0 rate is family's, and
      // stays $0.
      // Without a rate of their own, the room's rate night by night: Mon–Thu
      // at its busy-night rate (shared util/airbnbPrice, PEAK_FEE_LABEL).
      const own = g?.pricing?.find((x: any) => String(x.room) === String(r.room))?.price;
      const rateOn = (night: string) => Number(own ?? (room ? nightlyRate(room, night) : 0));
      const nights = Array.from({ length: r.duration }, (_, i) => addNights(start, i));
      const loyaltyPerNight = Number(g?.loyaltyDiscountPerNight) || 0;
      const cheaper = deals.filter(
        (d) => String(d.room) === String(r.room) && nights.includes(d.night) && d.price < usualNightly(rateOn(d.night), loyaltyPerNight),
      );
      const dealOn = new Map(cheaper.map((d) => [d.night, Number(d.price)] as const));
      const loyalty = loyaltyFee(loyaltyPerNight, r.duration - cheaper.length)?.amount ?? 0;
      const owed = nights.reduce((s, n) => s + (dealOn.get(n) ?? rateOn(n)), 0) + loyalty;
      stay = { id: "", room: room?.name ?? "Room", color: room?.color, start, nights: r.duration, guests: r.numberOfGuests, owed: round(owed) };
    } else {
      // The stay on hold that covers this night, in the room asked for or the
      // one the host moved them to. Covers, not starts: Book Rooms joins
      // touching nights into one stay. None: paid already, or taken off.
      const covers = (held.find((h) => h.id === guestId)?.stays ?? []).filter((s) => s.start <= start && start < addNights(s.start, s.nights));
      const s = covers.find((x) => x.room === room?.name) ?? (covers.length === 1 ? covers[0] : undefined);
      if (!s) continue;
      stay = { id: s.id, room: s.room, color: rooms.find((x) => x.name === s.room)?.color, start: s.start, nights: s.nights, guests: r.numberOfGuests, owed: s.owed, payBy: s.payBy ?? "" };
    }
    // Grouped as the Requests screen groups them: unanswered by phone,
    // answered by phone and the day they were sent.
    const key = pending ? `answer|${phoneKey(r.guestPhone)}` : `payment|${phoneKey(r.guestPhone)}|${keyOf(r.createdAt)}`;
    const card: Found = cards.get(key) ?? {
      id: String(r._id), waitsFor: pending ? "answer" : "payment", guestId, name: g?.name ?? r.guestName,
      hasPhone: !!textablePhone(g?.phone ?? r.guestPhone), sentAt: r.createdAt, stays: [], total: 0, requests: [],
      payBy: "", remindedAt: null, phone: textablePhone(g?.phone ?? r.guestPhone), alias: g?.alias ?? "", asked: r.guestName ?? "",
    };
    if (r.remindedAt && (!card.remindedAt || r.remindedAt > card.remindedAt)) card.remindedAt = r.remindedAt;
    card.requests.push(r);
    if (pending || !card.stays.some((x) => x.id === stay.id)) card.stays.push(stay);
    cards.set(key, card);
  }

  const out: Found[] = [];
  for (const card of cards.values()) {
    const sum = card.stays.reduce((s, x) => s + x.owed, 0);
    // Booking takes the guest's credit off; a hold has had it taken off.
    const off =
      card.waitsFor === "answer"
        ? unusedCredit((byId.get(card.guestId) as any)?.credits ?? []).total
        : (held.find((h) => h.id === card.guestId)?.partPaid ?? 0);
    // Family on $0 has nothing to pay, so a hold of theirs waits for nothing.
    if (card.waitsFor === "payment" && sum <= 0) continue;
    card.total = round(Math.max(0, sum - off));
    card.stays.sort((a, z) => a.start.localeCompare(z.start));
    // Several holds usually share one promise: the soonest is the one to keep.
    card.payBy = card.stays.map((x) => x.payBy ?? "").filter(Boolean).sort()[0] ?? "";
    out.push(card);
  }
  // Whoever has no answer yet first, then whoever arrives soonest.
  return out.sort((a, z) => a.waitsFor.localeCompare(z.waitsFor) || a.stays[0].start.localeCompare(z.stays[0].start));
};

export const loadOpenRequests = async (host: { _id: any; calendar?: any }, now = new Date()): Promise<OpenRequest[]> =>
  (await findOpen(host, now)).map(({ guestId, requests, phone, alias, asked, ...card }) => card);

/** A request nobody has answered, for matching a payment to it, at the total booking it would charge. */
export type Answer = AskedFor & { request: string; total: number };
export const loadAnswers = async (host: { _id: any; calendar?: any }, now = new Date()): Promise<Answer[]> => {
  const today = houseToday(now);
  return (await findOpen(host, now))
    .filter((c) => c.waitsFor === "answer" && c.total > 0 && c.stays.every((s) => s.nights === 0 || s.start >= today))
    .map((c) => {
      const first = c.stays.find((s) => s.nights > 0)!;
      return {
        request: c.id, total: c.total, guestId: c.guestId, name: c.name, alias: c.alias, asked: c.asked,
        phone: c.phone || c.id, partPaid: 0, settled: false,
        stays: [{ id: "", room: first.room, start: first.start, nights: first.nights, owed: c.total, open: true }],
      };
    });
};

/**
 * The reminder to pay, in the words of the hold confirmation TiMag already
 * sends (hooks/useMessaging, buildHoldText): the rooms, the total, and the
 * guest's own promised day said back to them, a firmer thing than "please pay
 * soon" (host, 2026-12-24: "another button text the reminder").
 */
export const reminderText = (o: { name: string; stays: { start: string; nights: number; room: string }[]; total: number; payBy: string; sender?: string; now: Date }) => {
  const money = `$${Number.isInteger(o.total) ? o.total : o.total.toFixed(2)}`;
  const promise = o.payBy
    ? `You mentioned you'd send payment by ${format(new Date(`${o.payBy}T00:00:00`), "EEE, MMM d")}. Thank you!`
    : "Just let me know when you'd like to send the payment.";
  return [
    `Hi ${o.name},`,
    "Just a friendly reminder, I'm holding these rooms for you:",
    ...stayLines(o.stays, o.now),
    `Total = ${money}`,
    "",
    promise,
    "",
    guestSignoff(o.sender),
  ].join("\n");
};

/** The host's "Text reminder": queues the text for the house phone, which sends it within seconds. */
export const sendPaymentReminder = async (host: { _id: any; calendar?: any; name?: string }, o: { id: string; sender?: string }, now = new Date()) => {
  const card = (await findOpen(host, now)).find((c) => c.id === o.id);
  if (!card || card.waitsFor !== "payment") throw new PaymentError(REFRESH);
  if (!card.phone) throw new PaymentError("There is no phone number to text for this guest.");
  const message = reminderText({ name: card.name, stays: card.stays.filter((s) => s.nights > 0), total: card.total, payBy: card.payBy, sender: o.sender || host.name, now });
  await OutgoingText.create({ host: host._id, phone: card.phone, message });
  await BookingRequest.updateMany({ _id: { $in: card.requests.map((r) => r._id) } }, { $set: { remindedAt: now } });
  return { message };
};

/** The next queued text for the phone, claimed, or null. A day old is no longer worth sending. */
export const nextOutgoingText = async (hostId: any, now: Date) => {
  const t: any = await OutgoingText.findOneAndUpdate(
    { host: hostId, textedAt: null, createdAt: { $gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) } },
    { $set: { textedAt: now } },
    { sort: { createdAt: 1 }, new: true },
  ).lean();
  return t ? { phone: t.phone as string, message: t.message as string, left: 0 } : null;
};

const REFRESH = "This request has changed. Refresh and look again.";

// Requests being booked right now, so a double tap cannot book one twice.
const busy = new Set<string>();

/**
 * "Payment received": one tap, and every stay in the request is booked, paid
 * and in the guest's text. `total` is what the host saw on the card. The text
 * says it, so if it has moved since, nothing happens and the host looks again.
 *
 * `paymentId`: the bank's payment that is this money, when TiMag matched it by
 * itself (util/settlePayment; host, 2026-12-27, "just auto confirm").
 */
export const markRequestPaid = async (
  host: { _id: any; calendar?: any; name?: string },
  o: { id: string; total: number; sender?: string; paymentId?: string },
  now = new Date(),
): Promise<{ willText: boolean }> => {
  if (busy.has(o.id)) throw new PaymentError("This one is already being saved.");
  busy.add(o.id);
  const pay = (guestId: string, stayIds: string[]) =>
    o.paymentId
      ? confirmPayment(host, o.paymentId, { guestId, stayIds, textGuest: true, sender: o.sender }, now)
      : confirmByHand(host, { guestId, stayIds, sender: o.sender }, now);
  try {
    const card = (await findOpen(host, now)).find((c) => c.id === o.id);
    if (!card || round(card.total) !== round(o.total)) throw new PaymentError(REFRESH);

    if (card.waitsFor === "answer") {
      const toBook = card.requests.filter((r) => r.duration > 0);
      if (toBook.length === 0 || card.total <= 0) throw new PaymentError("There is nothing to pay here. Open Requests to answer it.");
      // All or none: a guest who paid for six nights is not told about five.
      const roomName = await checkFree(host, toBook, now);
      for (const r of toBook) {
        const done = await autoBookRequest(r, now, true);
        if (!done.booked) throw new PaymentError(`Not everything could be booked (${done.reason}). Nothing was texted. Open Requests to finish it.`);
      }
      // Who it was booked for: a guest new to the house was added just now.
      const booked: any = await BookingRequest.findById(toBook[0]._id).select("autoBook.guest").lean();
      const guestId = String(booked?.autoBook?.guest ?? "");
      const held = (await loadHeldGuests(host, now)).find((g) => g.id === guestId)?.stays ?? [];
      const stayIds = held
        .filter((s) => toBook.some((r) => keyOf(r.date) === s.start && roomName.get(String(r.room)) === s.room))
        .map((s) => s.id);
      return await pay(guestId, stayIds);
    }
    return await pay(card.guestId, card.stays.map((s) => s.id));
  } finally {
    busy.delete(o.id);
  }
};

/** Throws, naming the night, unless every night asked for is free. Returns the rooms' names. */
const checkFree = async (host: { _id: any; calendar?: any }, requests: any[], now: Date): Promise<Map<string, string>> => {
  if (!host.calendar) throw new PaymentError("This house has no calendar.");
  const today = houseToday(now);
  const starts = requests.map((r) => keyOf(r.date)).sort();
  const until = requests.map((r) => addNights(keyOf(r.date), r.duration)).sort().pop()!;
  const house = await loadHouseNights(host._id, host.calendar, starts[0], until, today);
  const names = new Map(house.rooms.map((x) => [x.id, x.name] as const));
  const taken = new Set<string>();
  for (const r of requests) {
    for (let i = 0; i < r.duration; i++) {
      const night = addNights(keyOf(r.date), i);
      const spot = `${r.room}|${night}`;
      if (house.freeRoomsOn(night).some((x) => x.id === String(r.room)) && !taken.has(spot)) {
        taken.add(spot);
        continue;
      }
      throw new PaymentError(`${names.get(String(r.room)) ?? "The room"} is not free on ${format(new Date(`${night}T00:00:00`), "MMM d")}. Nothing was booked or texted. Open Requests to answer it.`);
    }
  }
  return names;
};
