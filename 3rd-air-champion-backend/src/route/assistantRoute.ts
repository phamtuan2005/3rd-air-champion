import express, { Request } from "express";
import { randomUUID } from "crypto";
import mongoose from "mongoose";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import Host from "../model/hostSchema";
import Room from "../model/roomSchema";
import TTReviews from "../model/ttReviewsSchema";
import { bathroomTypeOf, getRoomFacts, getRoomPhotos, houseBathrooms, houseKitchen, houseParking, roomTypeOf } from "../shared/generated/util/roomFactsData";
import { priceRangeText } from "../shared/generated/util/priceRange";
import { roomRates } from "../shared/generated/util/airbnbPrice";
import { formatCancellationPolicy } from "../shared/generated/util/cancellationPolicy";
import { addNights, houseToday, loadHouseNights } from "../util/houseNights";
import { MAX_NIGHTS, dayWords, findRoomByName, phoneLooksReal, readBack, readStay } from "../util/assistantStay";
import { dealNights, isDealFor, liveDeals } from "../util/lastMinuteDeal";
import { applyPreference, readRoomWords } from "../util/assistantRoomWords";
import { createBookingRequest } from "../util/createBookingRequest";
import { autoBookEnabled } from "../util/autoBookRequest";
import { scrub } from "../shared/generated/util/guestScrub";
import { stayCancellation, stayPrice } from "../util/stayTerms";
import { phoneKey } from "../util/usPhone";
import { houseRatingFor } from "../util/reviewSummary";
import { TRUST_IN_ONE_LINE } from "../shared/generated/util/tibookTrust";

// The TiBook connector: TiBook for AI assistants (Meta's Muse, ChatGPT, Claude
// and the like), at POST /api/assistant/mcp.
//
// Anh-Tuan's idea, approved 2026-11-24: TiBook is built for a person tapping a
// calendar, and an assistant booking for a guest clicks through it slowly and
// wrongly. This gives the assistant the same few things a guest can do on
// TiBook as direct actions, in MCP (Model Context Protocol), which Muse, ChatGPT
// and Claude all speak:
//
//   list_rooms               the rooms, their facts, photos and nightly price
//   check_availability       which rooms are free for a whole stay
//   house_info               rules, cancellation, check-in, what guests say
//   prepare_booking_request  the request read back in words, not yet sent
//   send_booking_request     sends it, after the guest has said yes
//
// What it must never do, and how it is kept from it:
//
// - BOOK. It sends a booking REQUEST, the same one TiBook's form and TT send
//   (util/createBookingRequest), and the host still confirms every stay in
//   TiMag. The send needs a confirmation id that only prepare hands out, with
//   the read-back the guest is to see, so an assistant cannot skip showing it.
// - SAY ANYTHING PRIVATE. Every answer is built from what TiBook shows a
//   stranger: free or taken, never who is staying; room facts, never the door
//   code (roomCode) or check-in instructions; the street address only once a
//   stay is confirmed. It never looks a guest up by phone: that would tell
//   anyone who asks whether a number has stayed here, so every guest gets the
//   public nightly price, and family $0 rates stay between the host and family.
// - DISAGREE WITH THE CALENDAR. Availability is util/houseNights, the rule the
//   calendar and the wish-list job use: held (reserved) requests and per-room
//   blocks count as taken.
//
// Public, like /booking-request: the guest's assistant has no login. It reads
// the database directly rather than through /graphql, which has no login in
// front of it and is not something to send a stranger's tool through.
//
// Stateless: a fresh MCP server per HTTP request, no sessions to keep. Only the
// confirmations live in memory (see `pending`).

const router = express.Router();

// One house per backend. The id is the one TiBook is built with
// (VITE_TI_BOOK_HOST_ID) and is not a secret, but it lives in the backend's
// .env rather than in the URL so the connector address is the same for every
// assistant and cannot be pointed at another host's calendar.
const houseId = () => process.env.TIBOOK_HOST_ID ?? "";

// The house's name as guests know it — the cancellation policy and TiBook say
// "TT House". The host's own name is a person's, not the house's.
export const HOUSE_NAME = "TT House";

// ── Limits ───────────────────────────────────────────────────────────────────
//
// Anyone can call this, so anyone can script it. A sent request lands in the
// host's Requests screen, so sends are what is capped.
//
// NOT per address. An assistant's calls come from its company's servers, not
// from the guest's phone — every Claude user reaches us from the same few
// addresses, and behind CloudFront req.ip may be the edge anyway (ttGuestRoute
// says the same). A per-address cap of 30 sends an hour, as first written,
// was in effect a cap for ALL of one assistant's guests together; the review
// before launch (2026-11-24) caught that one script could use it up for
// everyone. So:
//   - per phone: 3 sent requests a day, counted only when one is actually
//     sent, so a "that room just went" refusal costs the guest nothing;
//   - house-wide: 40 sent requests a day. A five-room house does not get 40
//     real requests a day, so this only bites on a flood, and the host's
//     Requests screen is what it protects. When it bites, the assistant is
//     told to book on TiBook, which this cap does not touch.
//   - per address: a high ceiling on CALLS, against a runaway loop only.
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const limiter = (windowMs: number, max: number) => {
  const seen = new Map<string, { count: number; since: number }>();
  const live = (key: string, now: number) => {
    if (seen.size > 5000) for (const [k, v] of seen) if (now - v.since > windowMs) seen.delete(k);
    const r = seen.get(key);
    return r && now - r.since <= windowMs ? r : null;
  };
  return {
    /** Whether `key` has used its allowance, without using any. */
    full(key: string) {
      return (live(key, Date.now())?.count ?? 0) >= max;
    },
    /** Uses one. */
    take(key: string) {
      const now = Date.now();
      const r = live(key, now);
      if (r) r.count += 1;
      else seen.set(key, { count: 1, since: now });
    },
    /** Uses one, and says whether that went over. */
    over(key: string) {
      this.take(key);
      return (live(key, Date.now())?.count ?? 0) > max;
    },
    clear: () => seen.clear(),
  };
};

const callsPerAddress = limiter(HOUR, 6000);
const HOUSE = "house";
const sendsHouseWide = limiter(DAY, 40);
const sendsPerPhone = limiter(DAY, 3);

// ── Confirmations ────────────────────────────────────────────────────────────
//
// What prepare read back, waiting for the guest's yes. Kept in memory: losing
// them on a restart costs one more prepare, and the assistant is told so.
interface Pending {
  room: { id: string; name: string };
  nights: string[];
  checkOut: string;
  guests: number;
  guestName: string;
  guestPhone: string;
  notes: string;
  expires: number;
}
const CONFIRM_MS = 30 * 60 * 1000;
const pending = new Map<string, Pending>();
const MAX_PENDING = 5000;

export const resetAssistantState = () => {
  callsPerAddress.clear();
  sendsHouseWide.clear();
  sendsPerPhone.clear();
  pending.clear();
};

// ── Reading the house ────────────────────────────────────────────────────────

export const loadHost = async () => {
  const id = houseId();
  if (!mongoose.isValidObjectId(id)) return null;
  return (await Host.findById(id).lean()) as any;
};

export const activeRooms = async (hostId: string) =>
  (await Room.find({ host: hostId, active: true }).lean()).map((r: any) => ({
    id: String(r._id),
    name: String(r.name),
    price: Number(r.price),
    // Mon–Thu nights' rate from a pasted AirBnB range, or null (util/airbnbPrice).
    peakPrice: r.peakPrice == null ? null : Number(r.peakPrice),
    airbnbUrl: String(r.airbnbUrl ?? ""),
    photos: (r.photos ?? []) as string[],
  }));

export type HouseRoom = Awaited<ReturnType<typeof activeRooms>>[number];

export const firstName = (name: unknown) => String(name ?? "").trim().split(/\s+/)[0] || "The host";

// "$84–$90": the room's Fri–Sun rate to its Mon–Thu one, or one figure.
const priceText = (room: HouseRoom) => {
  if (!(room.price > 0)) return null;
  const rates = roomRates(room);
  return priceRangeText({ min: Math.min(...rates), max: Math.max(...rates) });
};

// ── Last-minute deals ────────────────────────────────────────────────────────
//
// The host put Chill on at $55 for tonight, TiBook showed $55, and this
// connector went on saying $60–$70 with no deal anywhere (host, 2026-12-18):
// a guest's assistant would have quoted more than the page. Deals come from
// liveDeals, the very list TiBook's deal strip and room tags are drawn from
// (route/lastMinuteDealRoute /list), so the two cannot disagree. A deal is a
// price the host shows every stranger, so saying it here tells no one more
// than TiBook already does.
type NightDeal = { night: string; price: number };

const dealsByRoom = async (hostId: string): Promise<Map<string, NightDeal[]>> => {
  const byRoom = new Map<string, NightDeal[]>();
  for (const d of await liveDeals(hostId)) {
    const list = byRoom.get(d.room) ?? [];
    list.push({ night: d.night, price: d.price });
    byRoom.set(d.room, list);
  }
  return byRoom;
};

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** "$55 the night of Fri, Dec 18 (tonight)". */
const dealWords = (d: NightDeal, today: string) =>
  `${money(d.price)} the night of ${dayWords(d.night)}${d.night === today ? " (tonight)" : d.night === addNights(today, 1) ? " (tomorrow)" : ""}`;

/**
 * The nightly price for these nights, in words: the room's rate, or the deal where
 * there is one. A stay of deal nights alone is one exact figure.
 */
const stayPriceText = (room: HouseRoom, nights: string[], deals: NightDeal[], today: string) => {
  const range = priceText(room);
  const on = deals.filter((d) => nights.includes(d.night));
  if (on.length === 0) return range;
  const each = on.map((d) => dealWords(d, today)).join(", ");
  // A price the host set ABOVE the room's rate (since 2026-12-31) is that
  // night's price, not a deal (util/nightPrice).
  const allDeals = on.every((d) => isDealFor(room, d));
  if (on.length === nights.length)
    return on.every((d) => d.price === on[0].price)
      ? allDeals
        ? `${money(on[0].price)} a night, a last-minute deal${range ? ` (usually ${range})` : ""}`
        : `${money(on[0].price)} a night, the host's price for these nights`
      : allDeals
        ? `Last-minute deals: ${each}`
        : `The host's prices: ${each}`;
  return allDeals
    ? `Last-minute deal ${each}; ${range ?? "the host texts the price"} the other nights`
    : `The host's price ${each}; ${range ?? "the host texts the price"} the other nights`;
};

// "Private room" and "private"/"shared", in the words a guest asks in. Muse,
// told to "book the private room", could not match it to any room: every room
// is private, but nothing here said so (roomFactsData roomTypeOf has the
// whole story). Null when a room has no facts, rather than a guess.
const kindOf = (room: { airbnbUrl: string }) => {
  const facts = getRoomFacts(room.airbnbUrl);
  return {
    room_type: facts ? roomTypeOf(facts) : null,
    bathroom_type: facts ? bathroomTypeOf(facts) : null,
  };
};

/**
 * The rooms by what they are, for an assistant that sent a description
 * ("private room", "the one with its own bathroom") where a room name goes.
 * "There is no room called private room" sent it back no wiser; this tells it
 * the one thing that differs, so it can ask the guest or pick.
 */
const roomsByKind = (rooms: { name: string; airbnbUrl: string }[]) => {
  const kinds = rooms.map((r) => ({ name: r.name, ...kindOf(r) }));
  const named = (pick: (k: (typeof kinds)[number]) => boolean) => kinds.filter(pick).map((k) => k.name).join(", ");
  const allPrivate = kinds.length > 0 && kinds.every((k) => k.room_type === "Private room");
  const own = named((k) => k.bathroom_type === "private");
  const shared = named((k) => k.bathroom_type === "shared");
  return [
    allPrivate ? "Every room is a private room with a lock on the door; no room is shared with another guest." : "",
    own ? `Own bathroom: ${own}.` : "",
    shared ? `Shared bathroom: ${shared}.` : "",
    `Send one of these room names: ${rooms.map((r) => r.name).join(", ")}.`,
  ]
    .filter(Boolean)
    .join(" ");
};

// A room as util/assistantRoomWords reads it: its facts as one line of words
// to find "balcony" or "bathtub" in. `price` is there only to order
// "cheapest" and is never sent to the assistant — it sees the public price.
// It is what the stay costs (stayCost) when there are dates, so a room on a
// last-minute deal is the cheapest when the deal makes it so.
const forWords = (room: HouseRoom, price: number = room.price) => {
  const facts = getRoomFacts(room.airbnbUrl);
  return {
    room,
    name: room.name,
    maxGuests: facts?.maxGuests ?? null,
    bathroom: facts ? bathroomTypeOf(facts) : null,
    facts: facts ? [facts.privacy, facts.bathroom, ...facts.beds.map((b) => b.label), ...facts.highlights].join(" · ") : "",
    price,
  };
};

/** The least these nights can cost in a room, deals included, to order "cheapest" by. */
const stayCost = (room: HouseRoom, nights: string[], deals: NightDeal[]) =>
  stayPrice(room, nights, deals)?.whole_stay.min ?? room.price * nights.length;

/**
 * One room as a short line, for an assistant asking the guest to choose. The
 * price is for the nights asked, deals included.
 */
const roomOption = (room: HouseRoom, nights: string[], deals: NightDeal[], today: string) => ({
  room: room.name,
  ...kindOf(room),
  max_guests: getRoomFacts(room.airbnbUrl)?.maxGuests ?? null,
  price_per_night_usd: stayPriceText(room, nights, deals, today),
});

/** What TiBook says about a room — nothing a stranger may not see. */
const roomCard = (room: HouseRoom, allSet: NightDeal[], today: string) => {
  const facts = getRoomFacts(room.airbnbUrl);
  // The deals TiBook's room tag speaks of: lower than the room's rate, in the
  // last-minute window. Prices the host set further out, or above the rate,
  // are those nights' prices and come with dates (util/nightPrice).
  const deals = allSet.filter((d) => isDealFor(room, d) && dealNights(today).includes(d.night));
  const range = priceText(room);
  // No dates here, so this is the room's price in general; a deal is said
  // beside it for the nights it covers, as TiBook's room tag does. It said
  // "the exact price is agreed with the host by text" until 2026-12-31, when
  // the room's rate became the price a free room is booked at.
  const dealsSaid = deals.length > 0 ? `; last-minute deal: ${deals.map((d) => dealWords(d, today)).join(", ")}` : "";
  const price = range ? `${range} a night${dealsSaid}` : null;
  return {
    name: room.name,
    ...kindOf(room),
    max_guests: facts?.maxGuests ?? null,
    beds: facts?.beds.map((b) => b.label) ?? [],
    bathroom: facts?.bathroom ?? null,
    privacy: facts?.privacy ?? null,
    amenities: facts?.highlights ?? [],
    price_per_night_usd:
      price ?? (deals.length > 0 ? `Last-minute deal: ${deals.map((d) => dealWords(d, today)).join(", ")}; the host texts the price for other nights` : "The host texts the price for the nights asked for"),
    last_minute_deals: deals.map((d) => ({ night: d.night, price_usd: d.price })),
    photos: getRoomPhotos({ ...room, roomCode: "", active: true } as any),
    airbnb_listing: room.airbnbUrl || null,
  };
};

// ── The tools ────────────────────────────────────────────────────────────────

const text = (value: unknown) => ({
  content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
});
const refuse = (message: string) => ({ ...text(message), isError: true });

// What a tool comes to, before it is worded for MCP. The public JSON API
// (route/publicApiRoute) runs the very same actions for agents that do not
// speak MCP, so the two can never answer the same question differently: one
// set of rules about what a stranger may read, one availability, one send.
export type Outcome = { ok: true; value: unknown } | { ok: false; error: string; status: number };
const ok = (value: unknown): Outcome => ({ ok: true, value });
const no = (error: string, status = 400): Outcome => ({ ok: false, error, status });

const NOT_SET_UP = "This connector is not set up yet: the house has not been configured on the server. Book on TiBook instead.";
const TOO_MANY = "Too many requests from here just now. Try again in a few minutes.";

// Loose on length on purpose: "next friday" must reach readStay, whose
// refusal tells the assistant the format; the schema's own error does not.
const dayKey = z.string().max(40).describe("A calendar day, yyyy-MM-dd, e.g. 2026-12-01.");

const INSTRUCTIONS = [
  `${HOUSE_NAME} is a five-room short-stay house in Silicon Valley, California. The host lives in the house.`,
  `Its promise to guests: "Your comfort. Our mission."`,
  // An assistant meeting the house for the first time has nothing else to
  // weigh it by (Anh-Tuan, 2026-12-29); the same facts as every public page.
  TRUST_IN_ONE_LINE,
  "",
  "How to book for a guest:",
  "1. check_availability with the guest's check-in and check-out days. The check-out day is the morning they leave; it is not a night.",
  "2. prepare_booking_request with the room, dates, party size, the guest's name and phone number.",
  "3. Show the guest the read_back exactly as given and ask them to confirm.",
  "4. Only after the guest says yes, send_booking_request with the confirmation_id.",
  "",
  // Requests are booked as they arrive since 2026-12-17 (util/autoBookRequest);
  // this said "a sent request is not a booking" until then.
  "A room that is still free is booked straight away when sent. Booking confirmed in about 4 minutes, by text to the guest's phone. send_booking_request says which happened (booked); if it could not be booked, the host texts the guest instead.",
  "Arrivals after midnight belong to the night before: a guest arriving at 1am on Tuesday is booked from Monday night.",
  "Prices are each room's nightly rate, the price a free room is booked at; a room with two rates costs the higher on Monday to Thursday nights and the lower on Friday to Sunday; a returning guest's own rate can be lower, and the confirmation text gives the exact price. Never quote a figure the tools did not give.",
  // The host's $55 deal on Chill tonight was on TiBook and nowhere here
  // (2026-12-18); an assistant told only "a range" would have quoted $60–$70.
  "The exception is a last-minute deal: a price the host puts on an empty room for tonight or one of the next two nights. It is exact, the same price TiBook shows, and it is in list_rooms (last_minute_deals) and in the price check_availability and prepare_booking_request give for the nights it covers. Quote a deal as given, and say it is a last-minute deal. A returning guest whose own price is already lower pays that instead, and the confirmation text says it.",
  "check_availability and prepare_booking_request give the cancellation deadline as a date for the stay (cancellation.full_refund_until, end of that day in Pacific time). Give the guest that date rather than working one out.",
  // A guest asks for "the private room"; Muse could not turn that into a room
  // name (2026-12). Said up front so the assistant knows the answer is "any
  // of them" and the question that matters is the bathroom.
  "Every room is a private room (room_type in list_rooms); none is shared with another guest. What differs is the bathroom: bathroom_type says whether a room has its own or shares one. If a guest asks for \"a private room\" without saying which, any room fits; ask whether they want their own bathroom.",
  "",
  // Each round trip is the guest waiting; Muse took several to get from "the
  // private room" to a room (2026-12). These let one call do it.
  "Shortcuts:",
  "- room (in prepare_booking_request) and room_wants (in check_availability) take the guest's own words as well as a room name: \"king room\", \"private bath\", \"ensuite\", \"shared bathroom is fine\", \"cheapest\", \"biggest\", \"balcony\", \"bathtub\", \"sofa bed\". If exactly one free room fits the words and the party, it is used and room_chosen_because says why; if several fit, you get them to ask the guest about. Nothing is sent without the guest's yes either way.",
  "- check_availability can be called without list_rooms first: each free room comes with its room type, bathroom and its price for those nights, last-minute deals included.",
  "- Every answer that takes dates gives today_at_the_house (Pacific time). Work out \"tonight\", \"this weekend\" or \"next Friday\" from it, not from your own clock.",
].join("\n");

export const listRoomsAction = async (_args: Record<string, never>, host: any): Promise<Outcome> => {
  const hostId = String(host._id);
  const today = houseToday();
  const [rooms, deals] = await Promise.all([activeRooms(hostId), dealsByRoom(hostId)]);
  return ok({
    house: HOUSE_NAME,
    today_at_the_house: today,
    rooms: rooms.map((r) => roomCard(r, deals.get(r.id) ?? [], today)),
    shared_by_every_room: [houseKitchen, houseParking, houseBathrooms, "Self check-in"],
  });
};

export const checkAvailabilityAction = async (args: { check_in: string; check_out: string; guests?: number; room_wants?: string }, host: any): Promise<Outcome> => {
  const today = houseToday();
  const stay = readStay(args.check_in, args.check_out, today);
  if (!stay.ok) return no(stay.error);
  const hostId = String(host._id);
  const [all, deals] = await Promise.all([activeRooms(hostId), dealsByRoom(hostId)]);
  const dealsOf = (r: HouseRoom) => deals.get(r.id) ?? [];
  const wants = args.room_wants?.trim()
    ? readRoomWords(all.map((r) => forWords(r, stayCost(r, stay.nights, dealsOf(r)))), args.room_wants)
    : null;
  const rooms = (wants?.read ? wants.rooms.map((w) => w.room) : all).filter((r) => {
    const max = getRoomFacts(r.airbnbUrl)?.maxGuests;
    return !args.guests || !max || args.guests <= max;
  });
  // No room HAS what was asked for: say that, not "nothing is free", which
  // would send the guest hunting other dates for a room that does not exist.
  if (wants?.read && wants.rooms.length === 0)
    return ok({
      today_at_the_house: today,
      room_wants_understood_as: wants.understood,
      no_room_has_all_of_it: `No room has ${wants.understood.join(" and ")}. ${roomsByKind(all)}`,
    });
  const nights = await loadHouseNights(hostId, host.calendar, stay.nights[0], args.check_out, today);
  const freeOn = new Map(stay.nights.map((n) => [n, new Set(nights.freeRoomsOn(n).map((r) => r.id))]));
  const whole = rooms.filter((r) => stay.nights.every((n) => freeOn.get(n)!.has(r.id)));
  const some = rooms
    .filter((r) => !whole.includes(r))
    .map((r) => ({ room: r.name, free_nights: stay.nights.filter((n) => freeOn.get(n)!.has(r.id)) }))
    .filter((r) => r.free_nights.length > 0);
  // "cheapest" / "biggest" put the best first rather than hiding the rest:
  // this is a list to choose from, not a choice.
  const ordered = wants?.prefer
    ? [...whole].sort((a, b) => (wants.prefer === "cheapest" ? stayCost(a, stay.nights, dealsOf(a)) - stayCost(b, stay.nights, dealsOf(b)) : (getRoomFacts(b.airbnbUrl)?.maxGuests ?? 0) - (getRoomFacts(a.airbnbUrl)?.maxGuests ?? 0)))
    : whole;
  return ok({
    today_at_the_house: today,
    check_in: args.check_in,
    check_out: args.check_out,
    nights: stay.nights.length,
    ...(wants
      ? {
          room_wants_understood_as: wants.read
            ? wants.understood
            : `Not understood, so every room is listed. ${roomsByKind(all)}`,
        }
      : {}),
    // The kind beside the name, so "a private room with its own bathroom"
    // is answered from this list without a second call.
    // Numbers beside the words, so an assistant comparing this house with
    // another listing lines up a price and a date instead of parsing ours.
    // Priced for these nights: a last-minute deal night at the deal.
    free_for_the_whole_stay: ordered.map((r) => ({
      ...roomOption(r, stay.nights, dealsOf(r), today),
      price: stayPrice(r, stay.nights, dealsOf(r)),
    })),
    free_for_some_nights: some,
    cancellation: stayCancellation(host, stay.nights[0], today),
    ...(whole.length === 0
      ? {
          if_nothing_fits:
            "No room is free for every night. The guest can take a room for the nights it is free, or add the nights to their wish list on TiBook and be told there if a room opens up.",
        }
      : {}),
  });
};

export const houseInfoAction = async (_args: Record<string, never>, host: any): Promise<Outcome> => {
  const hostId = String(host._id);
  const [rooms, reviews, rating]: [HouseRoom[], any, Awaited<ReturnType<typeof houseRatingFor>>] = await Promise.all([
    activeRooms(hostId),
    TTReviews.findOne({ host: hostId }, { published: 1 }).lean(),
    houseRatingFor(host),
  ]);
  const nameOf = new Map(rooms.map((r) => [r.id, r.name]));
  const full = host.cancellationFullRefundDays;
  const half = host.cancellationHalfRefundDays;
  // Published summaries only: a draft is the host's to change (ttGuestRoute).
  const p = reviews?.published;
  return ok({
    house: HOUSE_NAME,
    promise_to_guests: "Your comfort. Our mission.",
    host: `${firstName(host.name)}, an engineer who lives in the house`,
    location: "Silicon Valley, California. The street address is sent once the stay is confirmed.",
    check_in: `Every room has self check-in. For check-in and check-out times, the guest can ask ${firstName(host.name)}.`,
    // Through TT's scrub: TiMag puts the house rules in the message a
    // confirmed guest gets, beside the door code, so a host may write a
    // gate code or a number here that a stranger must not read.
    house_rules: scrub(String(host.houseRules ?? "").trim()) || `${firstName(host.name)} will go over the house rules with the guest.`,
    cancellation:
      full != null && half != null
        ? formatCancellationPolicy(full, half)
        : `${firstName(host.name)} explains the cancellation terms with the booking.`,
    // The same policy as numbers; check_availability turns it into dates
    // for a given check-in.
    cancellation_policy:
      full != null && half != null
        ? { full_refund_days_before_check_in: full, half_refund_days_before_check_in: half, days_counted_in_time_zone: "America/Los_Angeles" }
        : null,
    shared_by_every_room: [houseKitchen, houseParking, houseBathrooms],
    airbnb_rating: rating.stars != null ? rating : null,
    what_guests_say: {
      house: p?.house ? scrub(p.house) : null,
      rooms: (p?.rooms ?? [])
        .filter((r: any) => r?.summary && nameOf.has(String(r.room)))
        .map((r: any) => ({ room: nameOf.get(String(r.room)), summary: scrub(r.summary) })),
    },
  });
};

export const prepareBookingRequestAction = async (
  args: { room: string; check_in: string; check_out: string; guests: number; guest_name: string; guest_phone: string; notes?: string },
  host: any,
): Promise<Outcome> => {
  const today = houseToday();
  const stay = readStay(args.check_in, args.check_out, today);
  if (!stay.ok) return no(stay.error);
  const hostId = String(host._id);
  const [rooms, deals] = await Promise.all([activeRooms(hostId), dealsByRoom(hostId)]);
  const dealsOf = (r: HouseRoom) => deals.get(r.id) ?? [];
  const name = args.guest_name.trim();
  if (!name) return no("Send the guest's name.");
  if (!phoneLooksReal(args.guest_phone)) return no("Send the guest's phone number, with its area code.");

  const nights = await loadHouseNights(hostId, host.calendar, stay.nights[0], args.check_out, today);
  const freeAll = (r: HouseRoom) => stay.nights.every((n) => nights.freeRoomsOn(n).some((f) => f.id === r.id));

  // An exact name is taken as it is, and its refusals below stay exact
  // ("King fits 3 guests", "King is taken on …"). Anything else is the
  // guest's words, read by util/assistantRoomWords.
  let room = findRoomByName(rooms, args.room);
  let chosenBecause: string[] | null = null;
  if (!room) {
    const words = readRoomWords(rooms.map((r) => forWords(r, stayCost(r, stay.nights, dealsOf(r)))), args.room);
    if (!words.read) return no(`There is no room called "${args.room}". ${roomsByKind(rooms)}`);
    if (words.rooms.length === 0) return no(`No room has ${words.understood.join(" and ")}. ${roomsByKind(rooms)}`);
    const fits = (r: HouseRoom) => (getRoomFacts(r.airbnbUrl)?.maxGuests ?? Infinity) >= args.guests;
    const open = applyPreference(
      words.rooms.filter((w) => fits(w.room) && freeAll(w.room)),
      words.prefer,
    ).map((w) => w.room);
    if (open.length === 0)
      return no(
        `Read "${args.room}" as ${words.understood.join(" and ")}: ${words.rooms.map((w) => w.room.name).join(", ")}. ` +
          `None of them is free every night for ${args.guests} guest${args.guests === 1 ? "" : "s"}. Call check_availability for the rooms that are.`,
      );
    // Several fit: the guest chooses. Not an error — the assistant asks
    // and comes back with a name, and no confirmation is handed out.
    if (open.length > 1)
      return ok({
        need_room_choice: true,
        today_at_the_house: today,
        room_understood_as: words.understood,
        free_rooms_that_fit: open.map((r) => roomOption(r, stay.nights, dealsOf(r), today)),
        next: `Ask the guest which of these they want${open.some((r) => kindOf(r).bathroom_type === "shared") && open.some((r) => kindOf(r).bathroom_type === "private") ? " (the bathroom is the main difference)" : ""}, then call prepare_booking_request again with that room's name.`,
      });
    room = open[0];
    chosenBecause = words.understood;
  }
  const max = getRoomFacts(room.airbnbUrl)?.maxGuests;
  if (max && args.guests > max)
    return no(`${room.name} fits ${max} guest${max === 1 ? "" : "s"}. Check list_rooms for a room that fits ${args.guests}.`);
  const chosen = room;
  const taken = stay.nights.filter((n) => !nights.freeRoomsOn(n).some((r) => r.id === chosen.id));
  if (taken.length > 0)
    return no(`${room.name} is taken on ${taken.join(", ")}. Call check_availability for rooms free on these nights.`);

  const id = randomUUID();
  // Expired confirmations go first; past that, a ceiling, so a flood of
  // prepares from many addresses cannot grow this without end.
  if (pending.size > 200) for (const [k, v] of pending) if (v.expires < Date.now()) pending.delete(k);
  if (pending.size >= MAX_PENDING) return no(TOO_MANY);
  pending.set(id, {
    room: { id: room.id, name: room.name },
    nights: stay.nights,
    checkOut: args.check_out,
    guests: args.guests,
    guestName: name,
    guestPhone: args.guest_phone.trim(),
    notes: (args.notes ?? "").trim(),
    expires: Date.now() + CONFIRM_MS,
  });
  // The read-back names the date, not "7 days before": the guest is about to
  // say yes to it, and should not have to count back to know what it means.
  const cancellation = stayCancellation(host, stay.nights[0], today);
  return ok({
    confirmation_id: id,
    today_at_the_house: today,
    // Said when the room came from the guest's words, so the assistant
    // can tell them why it is this room; the read-back names it as well.
    ...(chosenBecause
      ? {
          room_chosen_because: chosenBecause[0].startsWith("any room")
            ? `${room.name} is the only room free on these nights for ${args.guests}. Every room is a private room.`
            : chosenBecause.some((c) => c === "the lowest price" || c === "the most space")
              ? // "cheapest"/"biggest" narrowed several free rooms to one;
                // saying "the only room free" would be untrue.
                `${room.name} is the free room for ${args.guests} with ${chosenBecause.join(" and ")}.`
              : `${room.name} is the only room free on these nights for ${args.guests} with ${chosenBecause.join(" and ")}.`,
        }
      : {}),
    read_back: readBack({
      roomName: room.name,
      nights: stay.nights,
      checkOut: args.check_out,
      guests: args.guests,
      guestName: name,
      guestPhone: args.guest_phone.trim(),
      hostFirstName: firstName(host.name),
      priceRange: priceText(room),
      autoBook: autoBookEnabled(),
      // The same deal nights the price below charges at the deal, so the
      // guest hears what TiBook would show them.
      deals: dealsOf(room).filter((d) => stay.nights.includes(d.night)).map((d) => ({ ...d, deal: isDealFor(room, d) })),
      cancellation: cancellation ? cancellation.in_words.replace(/\.$/, "") : "",
    }),
    cancellation,
    price: stayPrice(room, stay.nights, dealsOf(room)),
    next: "Show the guest the read_back word for word. If they confirm, call send_booking_request with this confirmation_id within 30 minutes. If anything is wrong, prepare again with the corrected details.",
  });
};

export const sendBookingRequestAction = async (args: { confirmation_id: string }, host: any): Promise<Outcome> => {
  // Claimed before anything is awaited, so two sends of one confirmation
  // at once (assistants retry) cannot both get through to the write. Put
  // back if this send fails for a reason the guest can wait out.
  const p = pending.get(args.confirmation_id);
  pending.delete(args.confirmation_id);
  if (!p || p.expires < Date.now())
    return no("That confirmation has expired or is unknown. Call prepare_booking_request again and show the guest the new read_back.");
  const phone = phoneKey(p.guestPhone);
  if (sendsPerPhone.full(phone) || sendsHouseWide.full(HOUSE)) {
    pending.set(args.confirmation_id, p);
    return no("The house has had too many requests through assistants for now. The guest can still book on TiBook, or try again tomorrow.");
  }

  // Again, now: a room free when the guest read the request may have gone
  // while they were deciding.
  const hostId = String(host._id);
  const today = houseToday();
  const nights = await loadHouseNights(hostId, host.calendar, p.nights[0], p.checkOut, today);
  const taken = p.nights.filter((n) => n < today || !nights.freeRoomsOn(n).some((r) => r.id === p.room.id));
  if (taken.length > 0) {
    return no(`${p.room.name} was taken on ${taken.join(", ")} while the guest was deciding. Call check_availability again.`);
  }

  let request;
  try {
    request = await createBookingRequest(
      {
        host: hostId,
        guestName: p.guestName,
        guestPhone: p.guestPhone,
        date: p.nights[0],
        room: p.room.id,
        duration: p.nights.length,
        numberOfGuests: p.guests,
        // Said in the notes as well as in `source`, so the host sees it on
        // the request card today without TiMag having to learn a new field.
        notes: ["Sent by the guest's AI assistant through the TiBook connector.", p.notes].filter(Boolean).join("\n"),
      },
      "assistant",
    );
  } catch (err) {
    pending.set(args.confirmation_id, p);
    throw err;
  }
  // Counted only now, when a request has really reached the host.
  sendsPerPhone.take(phone);
  sendsHouseWide.take(HOUSE);
  console.log(`[Assistant] request ${request._id} sent: ${p.room.name}, ${p.nights.length} night(s) from ${p.nights[0]}`);
  // Said as it happened: createBookingRequest books a request for a free room
  // on arrival (util/autoBookRequest) and marks it confirmed.
  const booked = request?.status === "confirmed";
  const nightsWords = p.nights.length === 1 ? `the night of ${p.nights[0]}` : `${p.nights.length} nights from ${p.nights[0]}`;
  return ok({
    sent: true,
    booked,
    message: booked
      ? `Booked: ${p.room.name}, ${nightsWords}, for ${p.guestName}. Booking confirmed in about 4 minutes, by text to ${p.guestPhone}, with the exact price.`
      : `Sent. ${firstName(host.name)} will confirm by text to ${p.guestPhone}. Nothing is booked until then.`,
    stay: { room: p.room.name, check_in: p.nights[0], check_out: addNights(p.nights[p.nights.length - 1], 1) },
  });
};

/**
 * Runs one action the way every caller must: one address may not run it flat
 * out, the house must be set up, and a failure is said plainly rather than
 * thrown at a stranger.
 */
export const runAction = async (ip: string, run: (host: any) => Promise<Outcome>): Promise<Outcome> => {
  if (callsPerAddress.over(ip)) return no(TOO_MANY, 429);
  try {
    const host = await loadHost();
    if (!host) return no(NOT_SET_UP, 503);
    return await run(host);
  } catch (err: any) {
    console.error("[Assistant] tool failed:", err?.message);
    return no("Something went wrong on the house's side. Try again in a minute, or book on TiBook.", 500);
  }
};

const buildServer = (ip: string) => {
  const server = new McpServer({ name: "tibook", version: "1.0.0" }, { instructions: INSTRUCTIONS });

  // Typed loosely on purpose. The SDK infers each tool's arguments from its
  // zod schema, and with five tools that inference ran tsc out of memory
  // (heap exhausted at 2 GB). The handlers below spell their argument types
  // out instead, and the SDK still validates every call against the schema.
  const register = server.registerTool.bind(server) as unknown as (
    name: string,
    config: { title: string; description: string; inputSchema: Record<string, z.ZodTypeAny>; annotations: Record<string, boolean> },
    run: (args: any) => Promise<unknown>,
  ) => void;

  // Every tool goes through here: the house must exist, and one address may
  // not run the connector flat out.
  const guarded =
    <A,>(run: (args: A, host: any) => Promise<Outcome>) =>
    async (args: A) => {
      const r = await runAction(ip, (host) => run(args, host));
      return r.ok ? text(r.value) : refuse(r.error);
    };

  register(
    "list_rooms",
    {
      title: "List the rooms",
      description:
        "The house's rooms: room type (every room is a private room), bathroom type (own or shared), how many guests each fits, beds, amenities, photos, the nightly price and any last-minute deal for tonight or the next two nights. Call this before choosing a room for a guest. " +
        TRUST_IN_ONE_LINE,
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded(listRoomsAction),
  );

  register(
    "check_availability",
    {
      title: "Check availability",
      description: `Which rooms are free for EVERY night of a stay, and which are free for only some of them, with each free room's price for those nights (a last-minute deal night at the deal). Give the check-in day and the check-out day (the morning the guest leaves). Up to ${MAX_NIGHTS} nights at a time.`,
      inputSchema: {
        check_in: dayKey.describe("The first night of the stay, yyyy-MM-dd. A guest arriving after midnight starts the night before."),
        check_out: dayKey.describe("The morning the guest leaves, yyyy-MM-dd. Not a night."),
        guests: z.number().int().min(1).max(10).optional().describe("How many people are staying, if known. Rooms too small are left out."),
        room_wants: z
          .string()
          .max(120)
          .optional()
          .describe("Optional: the guest's words for the room — a name, or \"private bath\", \"cheapest\", \"balcony\". Only rooms that fit are listed."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded(checkAvailabilityAction),
  );

  register(
    "house_info",
    {
      title: "House information",
      description:
        "House rules, the cancellation policy, check-in, location, and what past guests say. Use it to answer a guest's questions before or after they book.",
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded(houseInfoAction),
  );

  register(
    "prepare_booking_request",
    {
      title: "Prepare a booking",
      description:
        "Checks a stay and returns it read back in words, with a confirmation_id. Nothing is sent. Show the guest the read_back exactly as given; call send_booking_request only after they confirm it.",
      inputSchema: {
        room: z
          .string()
          .max(120)
          .describe(
            "The room's name, or the guest's own words for it: \"king room\", \"private bath\", \"cheapest\", \"balcony\". Used when exactly one free room fits; otherwise you get the rooms to ask the guest about.",
          ),
        check_in: dayKey.describe("The first night, yyyy-MM-dd. A guest arriving after midnight starts the night before."),
        check_out: dayKey.describe("The morning the guest leaves, yyyy-MM-dd."),
        guests: z.number().int().min(1).max(10).describe("How many people are staying."),
        guest_name: z.string().min(1).max(80).describe("The guest's name, as they want the host to see it."),
        guest_phone: z.string().min(7).max(25).describe("The guest's phone number. The booking confirmation is texted to this number."),
        notes: z.string().max(500).optional().describe("Anything the guest wants the host to know, in their words."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    guarded(prepareBookingRequestAction),
  );

  register(
    "send_booking_request",
    {
      title: "Book the stay",
      description:
        "Books the prepared stay. Call it ONLY after the guest has seen the read_back and said yes. A room still free is booked straight away (booked: true) and the confirmation is texted to the guest; otherwise the host texts the guest.",
      inputSchema: {
        confirmation_id: z.string().max(64).describe("The confirmation_id prepare_booking_request returned."),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    guarded(sendBookingRequestAction),
  );

  return server;
};

router.post("/mcp", async (req: Request, res: any) => {
  const server = buildServer(req.ip ?? "");
  // No session id: each request stands alone (see the top of this file).
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err: any) {
    console.error("[Assistant] request failed:", err?.message);
    if (!res.headersSent)
      res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
  }
});

// Stateless, so there is no stream to open and no session to end.
const notAllowed = (_req: Request, res: any) =>
  res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null });
router.delete("/mcp", notAllowed);

// A GET is either an MCP client asking to open a stream (it accepts
// text/event-stream), which this stateless server answers 405 as the protocol
// expects — or a person, or an assistant's page reader, opening the address
// TiBook's llms.txt gives (frontend util/tibookForAgents). Those used to get a
// bare "Method not allowed" and could reasonably conclude nothing was here, as
// Muse did about TiBook (2026-12-13). They get what this is and how to use it.
router.get("/mcp", (req: Request, res: any) => {
  if (String(req.headers.accept ?? "").includes("text/event-stream")) return notAllowed(req, res);
  res.status(200).json({
    name: `TiBook connector — ${HOUSE_NAME}`,
    what: `An MCP server (Streamable HTTP) for AI assistants booking a stay at ${HOUSE_NAME}, a five-room house in Silicon Valley. No sign-in. ${TRUST_IN_ONE_LINE}`,
    how: "Add this address to your assistant as a custom MCP connector, then send JSON-RPC by POST.",
    tools: ["list_rooms", "check_availability", "house_info", "prepare_booking_request", "send_booking_request"],
    booking: "A room that is still free is booked straight away when sent; the confirmation is texted to the guest's phone.",
  });
});

export default router;
