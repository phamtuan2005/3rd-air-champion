// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/tibookRoomPage.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import {
  bathroomTypeOf,
  getRoomFacts,
  getRoomPhotos,
  houseBathrooms,
  houseKitchen,
  houseParking,
  roomFacts,
  roomTypeOf,
} from "./roomFactsData";
import { nightlyRate } from "./airbnbPrice";
import { PriceRange, priceRangeOf, priceRangeText } from "./priceRange";
import {
  cancellationDeadlineLines,
  cancellationDeadlines,
  cancellationHeadline,
  cancellationTiers,
  CancellationDeadlines,
} from "./cancellationPolicy";
import { GUIDE_PAGES, GuideKey, cleanOrigin, connectorUrl, guideHref, guideLang, openApiUrl, publicApiUrl, roomPageUrl, roomsUrl } from "./tibookSite";
import { TRUST_LABEL, TRUST_LINES, TRUST_REVIEW } from "./tibookTrust";
import { roomType } from "./types/roomType";

// TiBook's public room pages: /rooms and /rooms/<room>, one plain HTML page per
// room that a search engine or an AI assistant can read without running
// anything.
//
// Why (Anh-Tuan, 2026-12-17): a guest's assistant (Meta's Muse) asked for a
// room at TT House found the Airbnb listings and not TiBook. TiBook is one
// app at one opaque address, and its rooms exist only after JavaScript runs,
// so there was no page about a room for anything to find. These pages are that
// page: the photos, who it fits, the beds, the bathroom, what it has, the
// nightly price, and the cancellation terms with a date on them.
//
// Built here and not in the backend because it is TiBook's own wording: the
// same facts (roomFactsData), the same nightly price (priceRange), the same
// cancellation sentences and TiBook's six languages, through a translator the
// caller passes. The backend copies this file (scripts/sync-cleaning-rule.js)
// and serves the pages with the live price and policy (route/roomPagesRoute).
//
// What a stranger may read and no more, as everywhere TiBook faces one: no
// door code (roomCode), no check-in instructions, no street address, free or
// taken but never who, and the public range rather than any guest's own rate.

// ── Languages ────────────────────────────────────────────────────────────────

export type PageLang = "en" | "de" | "zh" | "ko" | "es" | "vi";
export const PAGE_LANGS: PageLang[] = ["en", "de", "zh", "ko", "es", "vi"];

// Each language named in itself, as TiBook's Look menu names them: the guest
// who needs the switch is the one who cannot read the others.
const LANG_NAMES: Record<PageLang, string> = {
  en: "English",
  de: "Deutsch",
  zh: "中文",
  ko: "한국어",
  es: "Español",
  vi: "Tiếng Việt",
};

// The tag for <html lang> and hreflang. TiBook's Chinese is Simplified and its
// Spanish Latin American (TIBOOK.md), and the tags say so.
export const PAGE_LANG_TAGS: Record<PageLang, string> = { en: "en", de: "de", zh: "zh-Hans", ko: "ko", es: "es-419", vi: "vi" };
const LOCALES: Record<PageLang, string> = { en: "en-US", de: "de-DE", zh: "zh-CN", ko: "ko-KR", es: "es-419", vi: "vi-VN" };

export const isPageLang = (v: unknown): v is PageLang => typeof v === "string" && (PAGE_LANGS as string[]).includes(v);

export type Translate = (en: string, vars?: Record<string, string | number>) => string;

/** A yyyy-MM-dd key as the reader writes a date: "Sun, Jan 3, 2027", "So., 3. Jan. 2027". */
export const pageDate = (lang: PageLang) => {
  const f = new Intl.DateTimeFormat(LOCALES[lang], {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    // The key IS a calendar day; read in UTC it stays that day for every reader.
    timeZone: "UTC",
  });
  return (key: string) => f.format(new Date(`${key}T00:00:00Z`));
};

// ── What the page is built from ──────────────────────────────────────────────

export interface PageRoom {
  name: string;
  /** The room's own nightly rate; only its public range is ever shown. */
  price: number;
  /** Its Mon–Thu rate from a pasted AirBnB range, or null (util/airbnbPrice). */
  peakPrice?: number | null;
  airbnbUrl: string;
  photos: string[];
}

export interface PageHouse {
  hostFirstName: string;
  fullRefundDays: number | null;
  halfRefundDays: number | null;
  rating: { stars: number; reviews: number } | null;
}

/** Dates a reader asked about, and what the calendar says for one room. */
export type StayCheck =
  | { ok: true; checkIn: string; checkOut: string; nights: string[]; takenNights: string[] }
  | { ok: false; checkIn: string; checkOut: string; problem: "order" | "range" };

export interface PageText {
  lang: PageLang;
  t: Translate;
  /** The house's today, yyyy-MM-dd: where the cancellation deadline counts from. */
  today: string;
  /** The longest stay the page checks, the same cap as the connector. */
  maxNights: number;
}

// ── Pieces ───────────────────────────────────────────────────────────────────

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// Inside <script type="application/ld+json">, only a "<" can end the script early.
export const jsonLd = (data: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;

// The non-breaking space roomFactsData ties a dash with is for TiBook's narrow
// cards; on a page it only makes a long line harder to wrap.
export const plain = (s: string) => s.replace(/\u00a0/g, " ");

export const HOUSE_NAME = "TT House";
export const HOUSE_CITY = "Milpitas";
const MOTTO_EN = "“Your comfort. Our mission.” — TT House's promise to you";

export const photosOf = (room: PageRoom) =>
  getRoomPhotos({ id: "", name: room.name, price: room.price, roomCode: "", active: true, photos: room.photos, airbnbUrl: room.airbnbUrl } as roomType);

export const kindLine = (facts: roomFacts | undefined, t: Translate) => {
  if (!facts || roomTypeOf(facts) !== "Private room") return "";
  const bath = bathroomTypeOf(facts);
  return bath === "private"
    ? t("Private room · own bathroom")
    : bath === "shared"
      ? t("Private room · shared bathroom")
      : "";
};

export const withLang = (url: string, lang: PageLang, extra: Record<string, string> = {}) => {
  const q = new URLSearchParams({ ...(lang === "en" ? {} : { lang }), ...extra }).toString();
  return q ? `${url}?${q}` : url;
};

/** The stay a reader asked about, by its nights. Nights before `today` count as gone. */
export const readPageStay = (
  checkIn: unknown,
  checkOut: unknown,
  today: string,
  maxNights: number,
): { ok: true; checkIn: string; checkOut: string; nights: string[] } | { ok: false; checkIn: string; checkOut: string; problem: "order" | "range" } | null => {
  const isKey = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
  if (checkIn === undefined && checkOut === undefined) return null;
  const inKey = isKey(checkIn) ? checkIn : "";
  const outKey = isKey(checkOut) ? checkOut : "";
  if (!inKey || !outKey) return { ok: false, checkIn: inKey, checkOut: outKey, problem: "range" };
  if (outKey <= inKey) return { ok: false, checkIn: inKey, checkOut: outKey, problem: "order" };
  const nights: string[] = [];
  for (let d = inKey; d < outKey && nights.length <= maxNights; ) {
    nights.push(d);
    d = new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  }
  if (inKey < today || nights.length > maxNights) return { ok: false, checkIn: inKey, checkOut: outKey, problem: "range" };
  return { ok: true, checkIn: inKey, checkOut: outKey, nights };
};

export const deadlinesFor = (house: PageHouse, checkIn: string, today: string): CancellationDeadlines | null =>
  house.fullRefundDays != null && house.halfRefundDays != null
    ? cancellationDeadlines(checkIn, today, house.fullRefundDays, house.halfRefundDays)
    : null;

/** The lowest and highest nightly price across some rooms, as a stranger is shown them. */
export const spanOf = (rooms: PageRoom[]): PriceRange | null => {
  const ranges = rooms.map((r) => priceRangeOf(r)).filter((r): r is PriceRange => r !== null);
  return ranges.length ? { min: Math.min(...ranges.map((r) => r.min)), max: Math.max(...ranges.map((r) => r.max)) } : null;
};

/** These nights at the room's rate night by night, Mon–Thu at its busy-night rate (util/airbnbPrice). */
const stayTotal = (room: PageRoom, nights: string[]): PriceRange => {
  const total = Math.round(nights.reduce((s, n) => s + nightlyRate(room, n), 0) * 100) / 100;
  return { min: total, max: total };
};

/** A month from today: a check-in to show the cancellation deadline as a real date for. */
export const exampleCheckInFrom = (today: string) =>
  new Date(Date.parse(`${today}T00:00:00Z`) + 30 * 86_400_000).toISOString().slice(0, 10);

/**
 * Why to trust the house (util/tibookTrust), right under a page's heading
 * (Anh-Tuan, 2026-12-29: "Do not bury in footer"). The guest's own words stay
 * as they wrote them in every language, and say so to a screen reader.
 */
export const trustSection = ({ t }: PageText) =>
  [
    `<section class="trust" aria-label="${esc(t(TRUST_LABEL))}">`,
    `<ul>${TRUST_LINES.map((l) => `<li>${esc(t(l))}</li>`).join("")}</ul>`,
    `<p><span lang="en">“${esc(TRUST_REVIEW.quote)}”</span> — ${esc(t(TRUST_REVIEW.by))}</p>`,
    "</section>",
  ].join("\n");

// ── schema.org ───────────────────────────────────────────────────────────────

/** What every guest at the house has, whichever room: the same lines the pages show. */
export const HOUSE_AMENITIES = [houseKitchen, houseParking, houseBathrooms, "Self check-in"];

/** `rooms`: every room of the house the page knows, for the house's price range. */
export const houseNode = (origin: string, house: PageHouse, rooms: PageRoom[]) => ({
  "@type": "LodgingBusiness",
  "@id": `${origin}/book#house`,
  name: HOUSE_NAME,
  url: `${origin}/book`,
  description:
    'A five-room short-stay house in Silicon Valley, California, where the host lives. Its promise to guests: "Your comfort. Our mission." Booking confirmed in about 4 minutes, by text; the street address is sent once a stay is confirmed.',
  // The city, never the street: Airbnb already shows "Room in Milpitas" to
  // anyone, and a guest searching "private room Milpitas" (Anh-Tuan,
  // 2026-12-17) is searching by it. The street address still comes only once
  // the host confirms a stay.
  address: { "@type": "PostalAddress", addressLocality: HOUSE_CITY, addressRegion: "CA", addressCountry: "US" },
  areaServed: "Silicon Valley",
  amenityFeature: HOUSE_AMENITIES.map((name) => ({ "@type": "LocationFeatureSpecification", name, value: true })),
  ...(spanOf(rooms) ? { priceRange: priceRangeText(spanOf(rooms)!) } : {}),
  ...(house.rating && house.rating.reviews > 0
    ? {
        aggregateRating: {
          "@type": "AggregateRating",
          ratingValue: house.rating.stars,
          reviewCount: house.rating.reviews,
          bestRating: 5,
        },
      }
    : {}),
});

/**
 * A room's nightly rate in schema.org terms. A room with two rates gives both:
 * the lower one alone told an assistant $68 for a Monday booked at $85
 * (2026-12-31). One function for these pages and for TiBook's own data
 * (util/tibookStructuredData), so the two cannot say different prices.
 */
export const nightlyOffer = (range: PriceRange) => {
  const two = range.max > range.min;
  return {
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      priceCurrency: "USD",
      price: range.min,
      ...(two ? { minPrice: range.min, maxPrice: range.max } : {}),
      unitText: "night",
    },
    description:
      (two
        ? `The room's nightly rate: $${range.min} on Friday to Sunday nights, $${range.max} on Monday to Thursday nights; a free room is booked at it straight away.`
        : "The room's nightly rate; a free room is booked at it straight away.") +
      " A returning guest's own rate, or a last-minute deal, can be lower.",
  };
};

export const offerOf = (origin: string, room: PageRoom, house: PageHouse, stay?: StayCheck) => {
  const range = priceRangeOf(room);
  if (!range) return null;
  const dated = stay?.ok ? stay : null;
  return {
    "@type": "Offer",
    url: roomPageUrl(origin, room.name),
    itemOffered: { "@id": `${roomPageUrl(origin, room.name)}#room` },
    ...nightlyOffer(range),
    ...(dated
      ? {
          availabilityStarts: dated.checkIn,
          availabilityEnds: dated.checkOut,
          availability: dated.takenNights.length === 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
        }
      : {}),
    ...(house.fullRefundDays != null
      ? {
          // schema.org has no field for a stay's cancellation terms, so they
          // go in as named values an assistant can read as they are.
          additionalProperty: [
            { "@type": "PropertyValue", name: "Free cancellation, days before check-in", value: house.fullRefundDays },
            ...(house.halfRefundDays != null && house.halfRefundDays < house.fullRefundDays
              ? [{ "@type": "PropertyValue", name: "50% refund, days before check-in", value: house.halfRefundDays }]
              : []),
            { "@type": "PropertyValue", name: "Cancellation deadline time zone", value: "America/Los_Angeles" },
          ],
        }
      : {}),
  };
};

/** One room in schema.org terms, with the house it is in and its offer. */
export const roomJsonLd = (originIn: string, room: PageRoom, house: PageHouse, stay?: StayCheck, rooms: PageRoom[] = [room]) => {
  const origin = cleanOrigin(originIn);
  const facts = getRoomFacts(room.airbnbUrl);
  const photos = photosOf(room);
  const url = roomPageUrl(origin, room.name);
  const offer = offerOf(origin, room, house, stay);
  const feature = (name: string, value = true) => ({ "@type": "LocationFeatureSpecification", name, value });
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        ...houseNode(origin, house, rooms),
        ...(offer ? { makesOffer: [offer] } : {}),
        potentialAction: {
          "@type": "ReserveAction",
          description: "Ask to book. A room still free is booked straight away, and the confirmation is texted to the guest.",
          target: [
            { "@type": "EntryPoint", urlTemplate: `${origin}/book`, name: "TiBook" },
            { "@type": "EntryPoint", urlTemplate: connectorUrl(origin), httpMethod: "POST", contentType: "application/json", name: "TiBook connector for AI assistants (MCP)" },
            { "@type": "EntryPoint", urlTemplate: `${publicApiUrl(origin)}/booking-requests/prepare`, httpMethod: "POST", contentType: "application/json", name: "TiBook public API (see openapi.json)" },
          ],
        },
      },
      {
        "@type": "HotelRoom",
        "@id": `${url}#room`,
        name: room.name,
        url,
        containedInPlace: { "@id": `${origin}/book#house` },
        ...(facts
          ? {
              description: plain([roomTypeOf(facts), facts.privacy, facts.bathroom].filter(Boolean).join(". ") + "."),
              occupancy: { "@type": "QuantitativeValue", maxValue: facts.maxGuests },
              bed: facts.beds.map((b) => b.label).join(", "),
              amenityFeature: [
                feature("Private bathroom", bathroomTypeOf(facts) === "private"),
                ...facts.highlights.map((h) => feature(h)),
                ...[houseKitchen, houseParking, houseBathrooms].map((h) => feature(h)),
              ],
            }
          : {}),
        ...(photos.length > 0 ? { image: photos } : {}),
      },
    ],
  };
};

// ── The page ─────────────────────────────────────────────────────────────────

const STYLE = `
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1f2937;background:#f9fafb;line-height:1.5}
main{max-width:760px;margin:0 auto;padding:16px}
header,footer{max-width:760px;margin:0 auto;padding:12px 16px;font-size:14px;color:#4b5563}
a{color:#4f46e5}
h1{font-size:28px;margin:8px 0 4px}
h2{font-size:18px;margin:24px 0 8px}
.kind{color:#4b5563;margin:0 0 12px}
.photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px}
.photos img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:12px;background:#e5e7eb}
.card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px 16px;margin:8px 0}
.btn{display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:10px 16px;border-radius:10px;font-weight:600}
.ok{color:#047857;font-weight:600}.no{color:#b45309;font-weight:600}
form{display:flex;flex-wrap:wrap;gap:8px;align-items:end}
label{display:flex;flex-direction:column;font-size:14px}
input{font:inherit;padding:6px 8px;border:1px solid #d1d5db;border-radius:8px}
button{font:inherit;padding:8px 14px;border-radius:8px;border:0;background:#4f46e5;color:#fff;font-weight:600}
.trust{background:#ecfdf5;border:1px solid #a7f3d0;border-radius:12px;padding:10px 14px;margin:8px 0 12px;color:#065f46;font-size:15px}
.trust ul{list-style:none;margin:0;padding:0}
.trust li{padding-left:22px;position:relative;margin:2px 0}
.trust li::before{content:"✓";position:absolute;left:0;font-weight:700}
.trust p{margin:6px 0 0}
.langs a{margin-right:10px}
code{font-size:13px;word-break:break-all}
ul{padding-left:20px}
`;

export interface Shell {
  origin: string;
  text: PageText;
  title: string;
  description: string;
  /** The address of this page in English, with no dates: the one to index. */
  canonicalPath: string;
  /** A page about dates is for the reader who asked, not for an index. */
  dated: boolean;
  data: unknown;
  body: string;
  /**
   * The languages this page is written in, for hreflang and the footer's
   * switch. A page in one language has one address, whatever the language:
   * /rooms/zh/milpitas-minsu, never that with ?lang=zh behind it. Every room page is in all six; a guide page (tibookGuidePages)
   * only in the ones it was written for, because a switch to a language the
   * page does not have would be English under another address.
   */
  langs?: PageLang[];
}

export const shell = ({ origin, text, title, description, canonicalPath, dated, data, body, langs = PAGE_LANGS }: Shell) => {
  const { lang, t } = text;
  const canonical = langs.length > 1 ? withLang(`${origin}${canonicalPath}`, lang) : `${origin}${canonicalPath}`;
  // A page in one language has no other to point to, and hreflang naming only
  // itself is noise to a search engine.
  const alternates = (langs.length > 1 ? langs : []).map(
    (l) => `<link rel="alternate" hreflang="${PAGE_LANG_TAGS[l]}" href="${esc(withLang(`${origin}${canonicalPath}`, l))}" />`,
  );
  return [
    "<!doctype html>",
    `<html lang="${PAGE_LANG_TAGS[lang]}">`,
    "<head>",
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    dated ? '<meta name="robots" content="noindex, follow" />' : "",
    `<link rel="canonical" href="${esc(canonical)}" />`,
    ...alternates,
    langs.length > 1 ? `<link rel="alternate" hreflang="x-default" href="${esc(`${origin}${canonicalPath}`)}" />` : "",
    '<link rel="alternate" type="text/markdown" title="TT House for AI assistants" href="/llms.txt" />',
    `<link rel="service-desc" type="application/openapi+json" href="${esc(openApiUrl(origin))}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="TiBook" />',
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    '<link rel="icon" href="/tibook-icon-192.png" />',
    `<style>${STYLE}</style>`,
    jsonLd(data),
    "</head>",
    "<body>",
    `<header><a href="${esc(withLang(roomsUrl(origin), lang))}">TiBook · ${HOUSE_NAME}</a></header>`,
    "<main>",
    body,
    "</main>",
    "<footer>",
    `<p>${esc(t(MOTTO_EN))}</p>`,
    langs.length < 2 ? "" : `<p class="langs">🌐 ${langs.map((l) =>
      l === lang
        ? `<strong lang="${PAGE_LANG_TAGS[l]}">${esc(LANG_NAMES[l])}</strong>`
        : `<a lang="${PAGE_LANG_TAGS[l]}" hreflang="${PAGE_LANG_TAGS[l]}" href="${esc(withLang(`${origin}${canonicalPath}`, l))}">${esc(LANG_NAMES[l])}</a>`,
    ).join(" ")}</p>`,
    "</footer>",
    "</body>",
    "</html>",
    "",
  ]
    .filter((line) => line !== "")
    .join("\n");
};

/** The dates form, kept on the page it is on, with the language kept too. */
export const datesForm = (action: string, text: PageText, stay?: StayCheck | null) => {
  const { t, lang, today } = text;
  return [
    `<form method="get" action="${esc(action)}">`,
    lang === "en" ? "" : `<input type="hidden" name="lang" value="${lang}" />`,
    `<label>${esc(t("Check-in"))}<input type="date" name="check_in" min="${today}" value="${esc(stay?.checkIn ?? "")}" required /></label>`,
    `<label>${esc(t("Check-out"))}<input type="date" name="check_out" min="${today}" value="${esc(stay?.checkOut ?? "")}" required /></label>`,
    `<button type="submit">${esc(t("Check these dates"))}</button>`,
    "</form>",
  ]
    .filter(Boolean)
    .join("\n");
};

const stayProblem = (stay: Extract<StayCheck, { ok: false }>, text: PageText) =>
  stay.problem === "order"
    ? text.t("Check-out comes after check-in.")
    : text.t("Pick a check-in from today on, for up to {n} nights.", { n: text.maxNights });

/** What the calendar says for one room on the dates asked, in sentences. */
const stayVerdict = (room: PageRoom, house: PageHouse, stay: StayCheck, text: PageText, date: (k: string) => string) => {
  const { t } = text;
  if (!stay.ok) return [`<p class="no">${esc(stayProblem(stay, text))}</p>`];
  if (stay.takenNights.length > 0)
    return [`<p class="no">${esc(t("{room} is taken on {nights}.", { room: room.name, nights: stay.takenNights.map(date).join(", ") }))}</p>`];
  const range = priceRangeOf(room);
  const deadlines = deadlinesFor(house, stay.checkIn, text.today);
  return [
    `<p class="ok">${esc(t("{room} is free every night from check-in {in} to check-out {out}.", { room: room.name, in: date(stay.checkIn), out: date(stay.checkOut) }))}</p>`,
    range
      ? `<p>${esc(t("About {range} for the whole stay.", { range: priceRangeText(stayTotal(room, stay.nights)) }))}</p>`
      : "",
    ...(deadlines ? cancellationDeadlineLines(deadlines, house.halfRefundDays ?? 0, date, t).map((l) => `<p>${esc(l)}</p>`) : []),
  ].filter(Boolean);
};

export interface RoomPageInput {
  origin: string;
  room: PageRoom;
  house: PageHouse;
  /** Every active room, for the links to the others. */
  rooms: PageRoom[];
  stay?: StayCheck | null;
  text: PageText;
}

/** /rooms/<room>: one room, in the reader's language. */
export const renderRoomPage = ({ origin: originIn, room, house, rooms, stay, text }: RoomPageInput) => {
  const origin = cleanOrigin(originIn);
  const { t, lang } = text;
  const date = pageDate(lang);
  const facts = getRoomFacts(room.airbnbUrl);
  const photos = photosOf(room);
  const range = priceRangeOf(room);
  const pageUrl = roomPageUrl(origin, room.name);
  const kind = kindLine(facts, t);
  const beds = facts?.beds.map((b) => t(b.label)).join(", ") ?? "";

  const title = `${t("{room} at TT House", { room: room.name })}${kind ? ` · ${kind}` : ""} · TiBook`;
  const description = [
    kind,
    facts ? t("{room} sleeps up to {max} · {beds}.", { room: room.name, max: facts.maxGuests, beds }) : "",
    range ? `${priceRangeText(range)}${t("/night")}` : "",
    house.fullRefundDays != null ? t("Free cancellation up to {days} days before check-in", { days: house.fullRefundDays }) : "",
  ]
    .filter(Boolean)
    .join(" · ");

  // The deadline for a check-in a reader can picture: a month from today
  // unless they asked about dates, so "7 days before" becomes a real date.
  const exampleCheckIn = stay?.ok ? stay.checkIn : exampleCheckInFrom(text.today);
  const deadlines = deadlinesFor(house, exampleCheckIn, text.today);

  const body = [
    `<h1>${esc(t("{room} at TT House", { room: room.name }))}</h1>`,
    kind ? `<p class="kind">${esc(kind)}</p>` : "",
    trustSection(text),
    photos.length
      ? `<section aria-label="${esc(t("Photos"))}" class="photos">${photos
          .map((src, i) => `<img src="${esc(src)}" alt="${esc(`${room.name} ${i + 1}/${photos.length}`)}" loading="${i < 2 ? "eager" : "lazy"}" />`)
          .join("")}</section>`
      : "",
    facts
      ? [
          `<p>${esc(t("{room} sleeps up to {max} · {beds}.", { room: room.name, max: facts.maxGuests, beds }))}</p>`,
          `<ul><li>${esc(plain(t(facts.privacy)))}</li><li>${esc(plain(t(facts.bathroom)))}</li></ul>`,
          `<h2>${esc(t("In the room"))}</h2>`,
          `<ul>${facts.highlights.map((h) => `<li>${esc(t(h))}</li>`).join("")}</ul>`,
        ].join("\n")
      : "",
    `<h2>${esc(t("Shared by every room"))}</h2>`,
    `<ul>${[houseKitchen, houseParking, houseBathrooms].map((h) => `<li>${esc(t(h))}</li>`).join("")}</ul>`,
    range
      ? `<div class="card"><p>${esc(
          t("This room is {range} a night. Pick your dates and book.", { range: priceRangeText(range) }),
        )}</p></div>`
      : "",
    house.fullRefundDays != null && house.halfRefundDays != null
      ? [
          `<h2>${esc(t("Cancellation"))}</h2>`,
          `<p><strong>${esc(cancellationHeadline(house.fullRefundDays, t))}</strong></p>`,
          stay?.ok || !deadlines
            ? ""
            : `<p>${esc(t("For a check-in on {date}:", { date: date(exampleCheckIn) }))} ${esc(cancellationDeadlineLines(deadlines, house.halfRefundDays, date, t).join(" "))}</p>`,
          `<p>${esc(cancellationTiers(house.fullRefundDays, house.halfRefundDays, t))}</p>`,
        ].join("\n")
      : "",
    `<h2 id="dates">${esc(t("Check your dates"))}</h2>`,
    `<div class="card">`,
    datesForm(`${pageUrl}#dates`, text, stay),
    ...(stay ? stayVerdict(room, house, stay, text, date) : []),
    "</div>",
    `<p><a class="btn" href="${esc(`${origin}/book`)}">${esc(t("Ask to book on TiBook"))}</a></p>`,
    `<p>${esc(t("If the room is free, it's booked for you straight away. Booking confirmed in about 4 minutes, by text."))}</p>`,
    rooms.length > 1
      ? `<h2>${esc(t("Other rooms"))}</h2><ul>${rooms
          .filter((r) => r.name !== room.name)
          .map((r) => {
            const k = kindLine(getRoomFacts(r.airbnbUrl), t);
            const dates = stay?.ok ? { check_in: stay.checkIn, check_out: stay.checkOut } : undefined;
            return `<li><a href="${esc(withLang(roomPageUrl(origin, r.name), lang, dates))}">${esc(r.name)}</a>${k ? ` · ${esc(k)}` : ""}</li>`;
          })
          .join("")}</ul>`
      : "",
    guidesSection(origin, text),
    agentsSection(origin, text),
  ]
    .filter(Boolean)
    .join("\n");

  return shell({
    origin,
    text,
    title,
    description,
    canonicalPath: new URL(pageUrl).pathname,
    dated: Boolean(stay),
    data: roomJsonLd(origin, room, house, stay ?? undefined, rooms.length > 0 ? rooms : [room]),
    body,
  });
};

// The guide pages' names, as links from every room page and the rooms page:
// a page nothing links to is one a search engine is slow to find and slow to
// trust. In the reader's language, even where the page they lead to is only in
// English, because the link is where they decide whether it is for them.
export const GUIDE_LABELS: Record<GuideKey, string> = {
  privateBathroom: "Private room with a private bathroom in Milpitas",
  greatMall: "Near the Great Mall and Milpitas BART",
  workStays: "For engineers and nurses working in Silicon Valley",
  techCompanies: "Near Samsung, Cisco and Nvidia in Milpitas",
  // Written only in Chinese and for a guest who reads it, so its link is in
  // Chinese on every page: translated, it would send a reader to a page they
  // cannot read.
  minsu: "Milpitas 民宿 · 独立卫浴 · 硅谷安静房间",
};

/** A page written only in Chinese keeps its Chinese name wherever it is linked. */
export const isChineseOnly = (key: GuideKey) => guideLang(key, "en") === "zh";

/** Links to the guide pages, each in the reader's language where it has one. */
export const guidesSection = (origin: string, text: PageText, except?: GuideKey) =>
  [
    `<h2>${esc(text.t("Which room fits your stay"))}</h2>`,
    "<ul>",
    ...GUIDE_PAGES.filter((g) => g.key !== except).map((g) => {
      const tag = PAGE_LANG_TAGS[guideLang(g.key, text.lang) as PageLang];
      const label = isChineseOnly(g.key) ? `<span lang="${tag}">${esc(GUIDE_LABELS[g.key])}</span>` : esc(text.t(GUIDE_LABELS[g.key]));
      return `<li><a hreflang="${tag}" href="${esc(guideHref(origin, g.key, text.lang))}">${label}</a></li>`;
    }),
    "</ul>",
  ].join("\n");

/** Where an assistant reading the page goes next. In English: it is for software. */
export const agentsSection = (origin: string, text: PageText) =>
  [
    `<h2>${esc(text.t("For AI assistants"))}</h2>`,
    '<ul lang="en">',
    `<li>MCP connector (no sign-in): <code>${esc(connectorUrl(origin))}</code></li>`,
    `<li>Public API: <code>${esc(publicApiUrl(origin))}</code> — <a href="${esc(openApiUrl(origin))}">OpenAPI description</a></li>`,
    '<li><a href="/llms.txt">llms.txt</a></li>',
    "</ul>",
  ].join("\n");

export interface RoomsIndexInput {
  origin: string;
  house: PageHouse;
  rooms: PageRoom[];
  /** Per room, what the calendar says on the dates asked; absent with no dates. */
  stays?: Map<string, StayCheck> | null;
  /** The dates asked about, when they could not be read. */
  problem?: Extract<StayCheck, { ok: false }> | null;
  text: PageText;
}

/** /rooms: every room on one page, to compare, and on asked-for dates, which are free. */
export const renderRoomsIndex = ({ origin: originIn, house, rooms, stays, problem, text }: RoomsIndexInput) => {
  const origin = cleanOrigin(originIn);
  const { t, lang } = text;
  const date = pageDate(lang);
  const asked = stays ? [...stays.values()].find((s) => s.ok) : undefined;
  const title = `${t("The rooms at TT House")} · TiBook`;
  const intro = t("Five private rooms in a house in Silicon Valley, California, where the host lives.");
  const body = [
    `<h1>${esc(t("The rooms at TT House"))}</h1>`,
    trustSection(text),
    `<p>${esc(intro)} ${esc(t("The street address is sent once your stay is confirmed."))}</p>`,
    `<h2 id="dates">${esc(t("Check your dates"))}</h2>`,
    `<div class="card">`,
    datesForm(`${roomsUrl(origin)}#dates`, text, asked ?? problem),
    problem ? `<p class="no">${esc(stayProblem(problem, text))}</p>` : "",
    "</div>",
    ...rooms.map((room) => {
      const facts = getRoomFacts(room.airbnbUrl);
      const kind = kindLine(facts, t);
      const range = priceRangeOf(room);
      const photo = photosOf(room)[0];
      const stay = stays?.get(room.name);
      const dates = stay?.ok ? { check_in: stay.checkIn, check_out: stay.checkOut } : undefined;
      const href = withLang(roomPageUrl(origin, room.name), lang, dates);
      return [
        '<div class="card">',
        photo ? `<a href="${esc(href)}"><img src="${esc(photo)}" alt="${esc(room.name)}" style="width:100%;max-height:220px;object-fit:cover;border-radius:10px" loading="lazy" /></a>` : "",
        `<h2><a href="${esc(href)}">${esc(room.name)}</a></h2>`,
        kind ? `<p class="kind">${esc(kind)}</p>` : "",
        facts ? `<p>${esc(t("{room} sleeps up to {max} · {beds}.", { room: room.name, max: facts.maxGuests, beds: facts.beds.map((b) => t(b.label)).join(", ") }))}</p>` : "",
        range ? `<p>${esc(priceRangeText(range))}${esc(t("/night"))}</p>` : "",
        ...(stay ? stayVerdict(room, house, stay, text, date) : []),
        "</div>",
      ]
        .filter(Boolean)
        .join("\n");
    }),
    `<p><a class="btn" href="${esc(`${origin}/book`)}">${esc(t("Ask to book on TiBook"))}</a></p>`,
    guidesSection(origin, text),
    agentsSection(origin, text),
  ]
    .filter(Boolean)
    .join("\n");

  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        ...houseNode(origin, house, rooms),
        containsPlace: rooms.map((r) => ({ "@type": "HotelRoom", "@id": `${roomPageUrl(origin, r.name)}#room`, name: r.name, url: roomPageUrl(origin, r.name) })),
        makesOffer: rooms.map((r) => offerOf(origin, r, house)).filter(Boolean),
      },
    ],
  };

  return shell({
    origin,
    text,
    title,
    description: `${intro} ${rooms.map((r) => r.name).join(", ")}.`,
    canonicalPath: new URL(roomsUrl(origin)).pathname,
    dated: Boolean(stays || problem),
    data,
    body,
  });
};

/** A page for an address that names no room: the rooms there are, kindly. */
export const renderNoSuchRoom = (originIn: string, rooms: PageRoom[], house: PageHouse, text: PageText) =>
  renderRoomsIndex({ origin: originIn, house, rooms, text }).replace(
    '<meta name="description"',
    '<meta name="robots" content="noindex, follow" />\n<meta name="description"',
  );

