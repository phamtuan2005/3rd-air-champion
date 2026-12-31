import express, { Request, Response, NextFunction } from "express";
import { z } from "zod";
import {
  Outcome,
  checkAvailabilityAction,
  houseInfoAction,
  listRoomsAction,
  prepareBookingRequestAction,
  runAction,
  sendBookingRequestAction,
} from "./assistantRoute";
import { MAX_NIGHTS } from "../util/assistantStay";
import { tibookPublicOrigin } from "../util/tibookPublicOrigin";
import { TRUST_IN_ONE_LINE } from "../shared/generated/util/tibookTrust";
import { connectorUrl, publicApiUrl, roomPageUrl, roomSlug, roomsUrl } from "../shared/generated/util/tibookSite";

// TiBook's public API: the house as plain JSON over HTTPS, at /api/public/v1.
//
// Anh-Tuan asked (2026-12-17) that a guest's AI assistant can find, compare
// and book TT House directly, and not only land on its Airbnb listing. The
// MCP connector (route/assistantRoute) does that for assistants that speak
// MCP and that the guest has connected. Many do neither: an agent that found
// a room page or llms.txt in a search can make an HTTP request and read an
// OpenAPI description, and that is all. This is for them.
//
// It is the connector's own actions, not a second copy of them: the same
// limits, the same "nothing a stranger may not see", the same availability
// rule (util/houseNights), and the same two-step booking REQUEST, where the
// send needs the confirmation id that came with the read-back the guest is to
// see. A sent request is still confirmed by the host in TiMag; nothing here
// books a stay.
//
// Open to any web origin (CORS *), unlike the rest of /api: a browser-based
// agent on another site must be able to read it, and there is nothing to
// protect with an origin check — no login, no cookie, nothing private. It is
// mounted before server.ts's own cors() for that reason.

const router = express.Router();

router.use((req: Request, res: any, next: NextFunction) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "86400");
  if (req.method === "OPTIONS") return res.status(204).end();
  next();
});

// The actions word their next steps for an MCP assistant ("call
// check_availability"). An agent here has endpoints, not tools, so it is told
// the endpoint instead; otherwise it looks for a tool it does not have.
const TOOL_TO_ENDPOINT: [RegExp, string][] = [
  [/\bsend_booking_request\b/g, "POST /booking-requests/send"],
  [/\bprepare_booking_request\b/g, "POST /booking-requests/prepare"],
  [/\bcheck_availability\b/g, "GET /availability"],
  [/\blist_rooms\b/g, "GET /rooms"],
  [/\bhouse_info\b/g, "GET /house"],
];
const forHttp = (s: string) => TOOL_TO_ENDPOINT.reduce((t, [tool, endpoint]) => t.replace(tool, endpoint), s);
const forHttpValue = (v: unknown): unknown =>
  typeof v === "string" ? forHttp(v) : Array.isArray(v) ? v.map(forHttpValue) : v && typeof v === "object"
    ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, forHttpValue(x)]))
    : v;

const send = (res: Response, r: Outcome): void => {
  if (r.ok) res.status(200).json(forHttpValue(r.value));
  else res.status(r.status).json({ error: forHttp(r.error) });
};

// Answers change as the calendar does, and an agent comparing stays should
// never be handed yesterday's "free".
const fresh = (res: Response) => res.setHeader("Cache-Control", "no-store");

const ipOf = (req: Request) => req.ip ?? "";

const bad = (res: Response, error: string): void => {
  res.status(400).json({ error });
};

/** A room as the connector describes it, plus where its public page is. */
const withPage = <T extends { name?: string; room?: string }>(r: T) => {
  const name = r.name ?? r.room ?? "";
  return { ...r, slug: roomSlug(name), page_url: roomPageUrl(tibookPublicOrigin(), name) };
};

// ── Reading ──────────────────────────────────────────────────────────────────

router.get("/", (_req, res) => {
  const origin = tibookPublicOrigin();
  res.json({
    name: "TiBook public API — TT House",
    openapi: `${publicApiUrl(origin)}/openapi.json`,
    rooms_page: roomsUrl(origin),
    mcp_connector: connectorUrl(origin),
    booking: "A room that is still free is booked straight away when sent; the confirmation is texted to the guest's phone.",
  });
});

router.get("/openapi.json", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.json(openApi(tibookPublicOrigin()));
});

router.get("/house", async (req: Request, res: any) => {
  fresh(res);
  send(res, await runAction(ipOf(req), (host) => houseInfoAction({}, host)));
});

router.get("/rooms", async (req: Request, res: any) => {
  fresh(res);
  const r = await runAction(ipOf(req), (host) => listRoomsAction({}, host));
  if (!r.ok) return send(res, r);
  const v = r.value as { rooms: { name: string }[] };
  res.json({ ...v, rooms: v.rooms.map(withPage) });
});

router.get("/rooms/:slug", async (req: Request, res: any) => {
  fresh(res);
  const r = await runAction(ipOf(req), (host) => listRoomsAction({}, host));
  if (!r.ok) return send(res, r);
  const rooms = (r.value as { rooms: { name: string }[] }).rooms;
  const room = rooms.find((x) => roomSlug(x.name) === String(req.params.slug).toLowerCase());
  if (!room)
    return res.status(404).json({ error: `No room "${req.params.slug}". The rooms are: ${rooms.map((x) => roomSlug(x.name)).join(", ")}.` });
  res.json(withPage(room));
});

const availabilityQuery = z.object({
  check_in: z.string().max(40),
  check_out: z.string().max(40),
  guests: z.coerce.number().int().min(1).max(10).optional(),
  room_wants: z.string().max(120).optional(),
});

router.get("/availability", async (req: Request, res: any) => {
  fresh(res);
  const q = availabilityQuery.safeParse(req.query);
  if (!q.success)
    return bad(res, "Send check_in and check_out as yyyy-MM-dd (check_out is the morning the guest leaves), and guests as a number from 1 to 10.");
  const r = await runAction(ipOf(req), (host) => checkAvailabilityAction(q.data, host));
  if (!r.ok) return send(res, r);
  const v = r.value as { free_for_the_whole_stay?: { room: string }[] };
  res.json(forHttpValue(v.free_for_the_whole_stay ? { ...v, free_for_the_whole_stay: v.free_for_the_whole_stay.map(withPage) } : v));
});

// ── Asking to book ───────────────────────────────────────────────────────────

const prepareBody = z.object({
  room: z.string().min(1).max(120),
  check_in: z.string().max(40),
  check_out: z.string().max(40),
  guests: z.number().int().min(1).max(10),
  guest_name: z.string().min(1).max(80),
  guest_phone: z.string().min(7).max(25),
  notes: z.string().max(500).optional(),
});

router.post("/booking-requests/prepare", async (req: Request, res: any) => {
  fresh(res);
  const b = prepareBody.safeParse(req.body ?? {});
  if (!b.success)
    return bad(
      res,
      "Send JSON with room, check_in, check_out (yyyy-MM-dd), guests (1 to 10), guest_name and guest_phone; notes is optional.",
    );
  send(res, await runAction(ipOf(req), (host) => prepareBookingRequestAction(b.data, host)));
});

router.post("/booking-requests/send", async (req: Request, res: any) => {
  fresh(res);
  const b = z.object({ confirmation_id: z.string().min(1).max(64) }).safeParse(req.body ?? {});
  if (!b.success) return bad(res, "Send JSON with the confirmation_id that /booking-requests/prepare returned.");
  send(res, await runAction(ipOf(req), (host) => sendBookingRequestAction(b.data, host)));
});

// ── The description ──────────────────────────────────────────────────────────

const day = { type: "string", format: "date", description: "A calendar day, yyyy-MM-dd." };
const error = { description: "Refused, with the reason in words to pass on.", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } };
const json = (description: string, schema: object = { type: "object" }) => ({
  description,
  content: { "application/json": { schema } },
});

export const openApi = (origin: string) => ({
  openapi: "3.1.0",
  info: {
    title: "TiBook public API — TT House",
    version: "1.0.0",
    description: [
      'TT House is a five-room short-stay house in Silicon Valley, California, where the host lives. Its promise to guests: "Your comfort. Our mission."',
      TRUST_IN_ONE_LINE,
      "",
      "No sign-in. Read the rooms, check a stay's availability, price and cancellation deadline, and book it for a guest.",
      "",
      "How to book for a guest:",
      "1. GET /availability with the check-in day and the check-out day (the morning the guest leaves; it is not a night).",
      "2. POST /booking-requests/prepare with the room, dates, party size, the guest's name and phone number.",
      "3. Show the guest the read_back exactly as given and ask them to confirm.",
      "4. Only after the guest says yes, POST /booking-requests/send with the confirmation_id, within 30 minutes.",
      "",
      "A room that is still free is booked straight away when sent (booked: true in the answer). Booking confirmed in about 4 minutes, by text to the guest's phone. If it could not be booked, the host texts the guest instead.",
      "Prices are each room's nightly rate, the price a free room is booked at; a room with two rates costs the higher on Monday to Thursday nights and the lower on Friday to Sunday, and the price for a stay's dates already adds them night by night; a returning guest's own rate can be lower, and the confirmation text gives the exact price. Never quote a figure this API did not give.",
      "The exception is a last-minute deal: a price the host puts on an empty room for tonight or one of the next two nights. It is exact, the same price TiBook shows, and it is in GET /rooms (last_minute_deals) and in the price GET /availability and POST /booking-requests/prepare give for the nights it covers. Quote it as given. A returning guest whose own price is already lower pays that instead, and the confirmation text says it.",
      "Cancellation deadlines are whole days in Pacific time (America/Los_Angeles): cancellation.full_refund_until_time is the exact moment.",
      `Arrivals after midnight belong to the night before. Up to ${MAX_NIGHTS} nights per booking.`,
      `The same actions are available as an MCP connector at ${connectorUrl(origin)}.`,
    ].join("\n"),
  },
  servers: [{ url: publicApiUrl(origin) }],
  externalDocs: { description: "Every room, with photos, prices and cancellation terms", url: roomsUrl(origin) },
  paths: {
    "/house": {
      get: {
        operationId: "houseInfo",
        summary: "House rules, cancellation policy, check-in, location and what past guests say",
        responses: { 200: json("The house."), 503: error },
      },
    },
    "/rooms": {
      get: {
        operationId: "listRooms",
        summary: "Every room: type, bathroom, guests, beds, amenities, photos, nightly price, any last-minute deals and its public page",
        responses: { 200: json("The rooms.", { type: "object", properties: { rooms: { type: "array", items: { $ref: "#/components/schemas/Room" } } } }), 503: error },
      },
    },
    "/rooms/{slug}": {
      get: {
        operationId: "getRoom",
        summary: "One room",
        parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" }, description: 'The room\'s name in lower case, e.g. "king".' }],
        responses: { 200: json("The room.", { $ref: "#/components/schemas/Room" }), 404: error },
      },
    },
    "/availability": {
      get: {
        operationId: "checkAvailability",
        summary: "Which rooms are free for every night of a stay, with the price for those nights (last-minute deals included) and the cancellation deadline",
        parameters: [
          { name: "check_in", in: "query", required: true, schema: day, description: "The first night. A guest arriving after midnight starts the night before." },
          { name: "check_out", in: "query", required: true, schema: day, description: "The morning the guest leaves. Not a night." },
          { name: "guests", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 10 }, description: "Party size; rooms too small are left out." },
          {
            name: "room_wants",
            in: "query",
            required: false,
            schema: { type: "string", maxLength: 120 },
            description: 'The guest\'s own words for the room: a name, or "private bath", "cheapest", "balcony".',
          },
        ],
        responses: {
          200: json("Free rooms for the stay.", {
            type: "object",
            properties: {
              today_at_the_house: day,
              check_in: day,
              check_out: day,
              nights: { type: "integer" },
              free_for_the_whole_stay: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    room: { type: "string" },
                    room_type: { type: ["string", "null"] },
                    bathroom_type: { type: ["string", "null"], enum: ["private", "shared", null] },
                    max_guests: { type: ["integer", "null"] },
                    price_per_night_usd: { type: ["string", "null"], example: "$75–$85" },
                    price: { oneOf: [{ $ref: "#/components/schemas/StayPrice" }, { type: "null" }] },
                    slug: { type: "string" },
                    page_url: { type: "string", format: "uri" },
                  },
                },
              },
              free_for_some_nights: {
                type: "array",
                items: { type: "object", properties: { room: { type: "string" }, free_nights: { type: "array", items: day } } },
              },
              cancellation: { oneOf: [{ $ref: "#/components/schemas/Cancellation" }, { type: "null" }] },
            },
          }),
          400: error,
          429: error,
        },
      },
    },
    "/booking-requests/prepare": {
      post: {
        operationId: "prepareBookingRequest",
        summary: "Check a stay and get it read back in words, with a confirmation_id. Nothing is sent.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["room", "check_in", "check_out", "guests", "guest_name", "guest_phone"],
                properties: {
                  room: { type: "string", maxLength: 120, description: 'A room name, or the guest\'s words for one ("private bath", "cheapest").' },
                  check_in: day,
                  check_out: day,
                  guests: { type: "integer", minimum: 1, maximum: 10 },
                  guest_name: { type: "string", maxLength: 80 },
                  guest_phone: { type: "string", maxLength: 25, description: "The booking confirmation is texted to this number." },
                  notes: { type: "string", maxLength: 500 },
                },
              },
            },
          },
        },
        responses: {
          200: json("The booking read back, or (need_room_choice) the rooms to ask the guest about.", {
            type: "object",
            properties: {
              confirmation_id: { type: "string" },
              read_back: { type: "array", items: { type: "string" }, description: "Show these lines to the guest word for word." },
              cancellation: { oneOf: [{ $ref: "#/components/schemas/Cancellation" }, { type: "null" }] },
              price: { oneOf: [{ $ref: "#/components/schemas/StayPrice" }, { type: "null" }] },
              need_room_choice: { type: "boolean" },
              next: { type: "string" },
            },
          }),
          400: error,
          429: error,
        },
      },
    },
    "/booking-requests/send": {
      post: {
        operationId: "sendBookingRequest",
        summary: "Book a prepared stay. ONLY after the guest has seen the read_back and said yes.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { type: "object", required: ["confirmation_id"], properties: { confirmation_id: { type: "string" } } },
            },
          },
        },
        responses: {
          200: json("Sent. A room still free is booked straight away (booked: true); otherwise the host texts the guest.", {
            type: "object",
            properties: { sent: { type: "boolean" }, booked: { type: "boolean" }, message: { type: "string" } },
          }),
          400: error,
          429: error,
        },
      },
    },
  },
  components: {
    schemas: {
      Error: { type: "object", properties: { error: { type: "string" } }, required: ["error"] },
      Room: {
        type: "object",
        properties: {
          name: { type: "string" },
          slug: { type: "string" },
          page_url: { type: "string", format: "uri" },
          room_type: { type: ["string", "null"] },
          bathroom_type: { type: ["string", "null"] },
          max_guests: { type: ["integer", "null"] },
          beds: { type: "array", items: { type: "string" } },
          amenities: { type: "array", items: { type: "string" } },
          price_per_night_usd: { type: "string" },
          last_minute_deals: {
            type: "array",
            description: "Exact prices the host has set for tonight or the next two nights, while the room is still free.",
            items: { type: "object", properties: { night: day, price_usd: { type: "number" } } },
          },
          photos: { type: "array", items: { type: "string", format: "uri" } },
        },
      },
      StayPrice: {
        type: "object",
        description:
          "At the room's nightly rate (min equals max; the shape is kept from when this was a range). A last-minute deal night is exact, at the deal; when every night is one, exact is true.",
        properties: {
          currency: { type: "string", const: "USD" },
          per_night: { type: "object", description: "For these nights, deals included.", properties: { min: { type: "number" }, max: { type: "number" } } },
          whole_stay: { type: "object", properties: { min: { type: "number" }, max: { type: "number" }, nights: { type: "integer" } } },
          last_minute_deals: {
            type: "array",
            description: "Only when a night of the stay has a deal.",
            items: { type: "object", properties: { night: day, price: { type: "number" } } },
          },
          usual_per_night: {
            oneOf: [{ type: "object", properties: { min: { type: "number" }, max: { type: "number" } } }, { type: "null" }],
            description: "Only with last_minute_deals: the room's usual nightly rate.",
          },
          exact: { type: "boolean", description: "Only with last_minute_deals: every night is a deal night." },
        },
      },
      Cancellation: {
        type: "object",
        description: "The deadlines for this stay. Days are the house's days, in Pacific time.",
        properties: {
          full_refund_until: day,
          full_refund_until_time: { type: "string", format: "date-time", example: "2027-01-24T23:59:59-08:00" },
          half_refund_until: { ...day, type: ["string", "null"] },
          half_refund_until_time: { type: ["string", "null"], format: "date-time" },
          refund_if_cancelled_today: { type: "string", enum: ["full", "half", "none"] },
          time_zone: { type: "string", const: "America/Los_Angeles" },
          in_words: { type: "string" },
        },
      },
    },
  },
});

export default router;
