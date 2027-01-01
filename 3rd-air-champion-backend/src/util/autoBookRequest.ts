import BookingRequest from "../model/bookingRequestSchema";
import Guest from "../model/guestSchema";
import Host from "../model/hostSchema";
import Room from "../model/roomSchema";
import LastMinuteDeal from "../model/lastMinuteDealSchema";
import { dayResolvers } from "../graphql/resolvers/day";
import { redirectHost } from "./hostRedirect";
import { phoneKey, phoneRegex } from "./usPhone";
import { addNights, houseToday, keyOf, loadHouseNights } from "./houseNights";
import { loyaltyFee } from "../shared/generated/util/loyaltyDiscount";
import { nightPrice } from "../shared/generated/util/nightPrice";
import { PEAK_FEE_LABEL } from "../shared/generated/util/airbnbPrice";

// A booking request, booked by the server the moment it arrives.
//
// Host, 2026-12-17: "I want to auto accept and book the guests in. Then auto
// send them the confirmation via phone." Asked who, they chose EVERYONE, not
// only guests TiMag already knows; and for a new guest: "auto add them to the
// guest database", at "the default room rate", and send "the welcome message
// … then send the booking confirmation". The texts themselves go out later,
// from the host's phone (route/reminderPhoneRoute, /next); this only books and
// records what it booked on the request (autoBook).
//
// It books what the host's Accept would have booked, nothing cleverer:
//  - HELD (reserved: true), as every row of TiMag's Book Rooms starts, and
//    priced by bookDays itself: the guest's own rate, or the room's.
//  - The guest's unused credit, all of it, marked used, as Book Rooms does
//    with its "Use $X credit" box left ticked.
//  - The guest's loyalty discount, as the one per-stay fee Book Rooms writes.
//  - New here: a last-minute deal night is charged the deal price. TiMag's
//    Accept never did; the host saw the deal in the request's note and fixed
//    the price by hand. Nobody does that by hand now, and a guest who took a
//    $55 deal must not be confirmed at $70. It is a per-stay fee, like the
//    loyalty discount, so the rate stays the guest's rate.
//
// Whatever it cannot do cleanly it leaves to the host: the request simply
// stays pending, as every request did before, and the host answers it in
// TiMag. A wish-list request (0 nights), a night in the past, a room taken
// since the guest looked, a phone the guest list refuses — all pending.

/** Off switch, kept in the server's .env: AUTO_BOOK_REQUESTS=off. */
export const autoBookEnabled = () => (process.env.AUTO_BOOK_REQUESTS ?? "").trim().toLowerCase() !== "off";

export const DEAL_FEE_LABEL = "Last-minute deal";
// The busy-night difference on a stay booked at the room's own rate: Mon–Thu
// nights cost the room's peakPrice (shared util/airbnbPrice; host, 2026-12-31:
// "Monday, Tue, Wed, Thurs peak, Friday, Sat, Sun low"). The booking is
// stamped at the quiet rate on every night, as bookDays stamps one price, and
// this per-STAY fee adds what the busy nights cost on top, the way a deal's
// fee takes off what its nights save. Counted once, like every fee. Its label
// is shared (util/airbnbPrice PEAK_FEE_LABEL) with a stay the host adds by hand
// (bookDays) and with Modify Booking, which has to know the row to rebuild it.
// What the nights the host priced above the room's rate add, for a guest with
// no rate of their own (util/nightPrice; host, 2026-12-31).
export const SET_PRICE_FEE_LABEL = "Nights at a set price";

// Characters the guest schema refuses in a name (model/guestSchema). A guest
// typing "Lan (Anna)" in TiBook must not lose her booking over brackets.
const NAME_REFUSED = /[`!@#$%^&*()_+=\[\]{};:"\\|,<>\/?~]/g;
export const cleanGuestName = (name: string) => name.replace(NAME_REFUSED, " ").replace(/\s+/g, " ").trim() || "Guest";

export interface AutoBookResult {
  booked: boolean;
  /** Why not, for the server log: the request is left to the host either way. */
  reason?: string;
}

// One guest at a time. TiBook sends every stay in a guest's cart at once, as
// separate requests; booked side by side, a new guest would be added twice and
// an unused credit taken off twice. One server process, so a promise chain per
// phone is enough.
const queues = new Map<string, Promise<unknown>>();
const oneAtATime = <T>(key: string, run: () => Promise<T>): Promise<T> => {
  const before = queues.get(key) ?? Promise.resolve();
  const next = before.catch(() => {}).then(run);
  queues.set(key, next);
  next.finally(() => {
    if (queues.get(key) === next) queues.delete(key);
  }).catch(() => {});
  return next;
};

/**
 * `byHost`: the host tapped "Payment received" on a request nobody had answered
 * (util/openRequests). Booked the same way, whatever the off switch says, but
 * the two texts below count as sent: that guest gets one text, the final
 * confirmation, not "on hold, please pay" a moment before it.
 */
export const autoBookRequest = (request: any, now = new Date(), byHost = false): Promise<AutoBookResult> =>
  oneAtATime(`${request.host}|${phoneKey(request.guestPhone)}`, () => bookIt(request, now, byHost));

const round2 = (n: number) => Math.round(n * 100) / 100;

const bookIt = async (request: any, now: Date, byHost: boolean): Promise<AutoBookResult> => {
  if (!byHost && !autoBookEnabled()) return { booked: false, reason: "switched off" };
  const nights = Number(request.duration);
  if (!Number.isInteger(nights) || nights < 1) return { booked: false, reason: "no nights (wish list)" };

  const host: any = await Host.findById(request.host).select("_id calendar").lean();
  if (!host?.calendar) return { booked: false, reason: "host has no calendar" };
  const room: any = await Room.findOne({ _id: request.room, host: host._id, active: true }).lean();
  if (!room) return { booked: false, reason: "room not found" };

  // Free on every night, by the same rule TiBook showed the guest: bookings,
  // HELD stays, blocked days and blocked rooms all count as taken (CLAUDE.md).
  const today = houseToday(now);
  const first = keyOf(request.date);
  if (first < today) return { booked: false, reason: "starts in the past" };
  const stay = Array.from({ length: nights }, (_, i) => addNights(first, i));
  const house = await loadHouseNights(host._id, host.calendar, first, addNights(first, nights), today);
  const roomId = String(room._id);
  if (!stay.every((n) => house.freeRoomsOn(n).some((r) => r.id === roomId)))
    return { booked: false, reason: "room not free every night" };

  // The guest, found by phone as TiBook finds them, or added.
  let guest: any = await Guest.findOne({ host: redirectHost(String(host._id)), phone: { $regex: phoneRegex(request.guestPhone) } });
  let newGuest = false;
  // A rate of their own for this room wins, flat on every night; without one
  // they pay the room's rate night by night, as TiBook showed them.
  const ownRate = !!guest?.pricing?.some((p: any) => String(p.room) === roomId);
  if (!guest) {
    // No rate of their own. From 2026-12-17 a new guest was written on at each
    // room's default rate (host: "The rate for the NEW guest can be set based
    // on the default room rate"), so a later change to a room's price did not
    // move under them. Since 2026-12-31 the room's price follows AirBnB by
    // weekday (util/airbnbPrice: Mon-Thu peak, Fri-Sun low), and that frozen
    // rate was the Fri-Sun one: from their second stay on they would never pay
    // a Mon-Thu night. The host chose (2026-12-31) that new guests follow the
    // room's prices until he gives them a rate himself. The welcome text then
    // lists no rates; the confirmation gives the price of what was booked.
    try {
      guest = await new Guest({
        name: cleanGuestName(String(request.guestName ?? "")),
        phone: request.guestPhone,
        host: redirectHost(String(host._id)),
        numberOfGuests: Math.max(1, Number(request.numberOfGuests) || 1),
        pricing: [],
      }).save();
    } catch (error: any) {
      return { booked: false, reason: `guest not added: ${error?.message ?? error}` };
    }
    newGuest = true;
  }

  // bookDays checks the nights again and throws if one was taken meanwhile.
  let days: any[];
  try {
    days = await dayResolvers.Mutation.bookDays(null, {
      calendar: host.calendar,
      date: `${first}T00:00:00`,
      guest: guest._id,
      isAirBnB: false,
      numberOfGuests: request.numberOfGuests,
      room: room._id,
      duration: nights,
      reserved: true,
    });
  } catch (error: any) {
    return { booked: false, reason: `not booked: ${error?.message ?? error}` };
  }
  const booking = days
    .flatMap((d: any) => d.bookings ?? [])
    .find(
      (b: any) =>
        String(b.room?._id ?? b.room) === roomId &&
        String(b.guest?._id ?? b.guest) === String(guest._id) &&
        b.startDate &&
        keyOf(b.startDate) === first,
    );
  const price = Number(booking?.price ?? 0);

  // Each night priced by the shared rule (util/nightPrice), with the price the
  // host set on that room-night: a deal below what the guest pays, or, for a
  // guest without their own rate, the night's price whatever it is (host,
  // 2026-12-31: set "the price for it" on any night). The booking is stamped
  // at one price a night; these per-STAY fees bring it to what the nights cost.
  const deals: any[] = await LastMinuteDeal.find({ host: host._id, room: room._id, night: { $in: stay.filter((n) => n >= today) } }).lean();
  const setOn = new Map(deals.map((d) => [d.night as string, Number(d.price)] as const));
  const loyaltyPerNight = Number(guest.loyaltyDiscountPerNight) || 0;
  const priced = stay.map((n) => ({ night: n, ...nightPrice(room, n, setOn.get(n), ownRate ? price : null, loyaltyPerNight) }));
  const dealNightsBooked = priced.filter((p) => p.deal);
  const dealOff = round2(dealNightsBooked.reduce((s, p) => s + (price - p.rate), 0));
  // Busy nights at the room's Mon–Thu rate, and nights the host priced above
  // the room's rate, each said for what it is.
  const peakOn = round2(priced.filter((p) => !p.deal && !p.raised).reduce((s, p) => s + (p.rate - price), 0));
  const setUp = round2(priced.filter((p) => p.raised).reduce((s, p) => s + (p.rate - price), 0));
  const fees: { label: string; amount: number }[] = [];
  if (peakOn > 0) fees.push({ label: PEAK_FEE_LABEL, amount: peakOn });
  if (setUp > 0) fees.push({ label: SET_PRICE_FEE_LABEL, amount: setUp });
  if (dealOff > 0) fees.push({ label: DEAL_FEE_LABEL, amount: -dealOff });
  // The loyalty discount on the other nights. A deal night already sells below
  // the guest's rate; both off the same night would be a discount on a discount.
  const loyalty = loyaltyFee(loyaltyPerNight, nights - dealNightsBooked.length);
  if (loyalty) fees.push(loyalty);
  if (fees.length > 0 && booking?._id) {
    await dayResolvers.Mutation.updateBookingFees(null, { _id: String(booking._id), fees });
  }

  // Unused credit, each one claimed on its own so it can only ever come off once.
  let creditUsed = 0;
  for (const c of (guest.credits ?? []).filter((c: any) => !c.used)) {
    const claimed = await Guest.updateOne(
      { _id: guest._id, credits: { $elemMatch: { _id: c._id, used: { $ne: true } } } },
      { $set: { "credits.$.used": true, "credits.$.usedOn": today } },
    );
    if (claimed.modifiedCount === 1) creditUsed += Number(c.amount) || 0;
  }

  await BookingRequest.updateOne(
    { _id: request._id },
    {
      $set: {
        status: "confirmed",
        autoBook: { at: now, guest: guest._id, newGuest, price, fees, creditUsed, welcomeTextedAt: byHost ? now : null, confirmTextedAt: byHost ? now : null },
      },
    },
  );
  return { booked: true };
};
