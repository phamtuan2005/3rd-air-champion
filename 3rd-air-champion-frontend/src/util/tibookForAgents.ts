import { getRoomFacts, houseBathrooms, houseKitchen, houseParking } from "./roomFactsData";
import { GUIDE_PAGES, cleanOrigin, connectorUrl, guideHref, openApiUrl, publicApiUrl, roomPageUrl, roomsUrl } from "./tibookSite";
import { GUIDE_LABELS, HOUSE_AMENITIES, HOUSE_CITY, PAGE_LANGS, PAGE_LANG_TAGS, PageLang } from "./tibookRoomPage";
import { TRUST_LINES, TRUST_REVIEW } from "./tibookTrust";

// What an AI assistant (Meta's Muse, ChatGPT, Claude) can read about TiBook
// WITHOUT running TiBook: /llms.txt, /robots.txt, /sitemap.xml, and a /book
// page whose <head> and <noscript> already say what TiBook is. Written at build
// time by the `tibook-for-agents` plugin in vite.config.ts.
//
// Why: the TiBook connector (backend route/assistantRoute, live since PR #52)
// worked, but nothing pointed to it. Anh-Tuan asked Muse to book "from TT
// House" and it did not find TiBook; asked again (2026-12-13), Muse said TiBook
// had "no special access for external AI agents through API, MCP or llms.txt".
// It was right about what it could see: /book was served as TiMag's shell
// (title "TiMag", no description), and the house and its rooms appeared only
// after JavaScript ran, which most assistants' page readers do not do.
//
// Nothing here says more than a room card shows a stranger: no door code, no
// street address, no guest's rate (prices live in the database; this is built
// without one, so it sends the assistant to list_rooms or TiBook for them).

// ── The address ──────────────────────────────────────────────────────────────
//
// TiBook's public address and the URLs hung off it live in tibookSite.ts, the
// one file the backend copies too (scripts/sync-cleaning-rule.js), so the room
// pages and the public API name the same address as llms.txt does. Re-exported
// here because this is where they were first written and imported from.
export {
  TIBOOK_ORIGIN,
  PLACEHOLDER_ORIGIN,
  isPlaceholderOrigin,
  cleanOrigin,
  connectorUrl,
  publicApiUrl,
  openApiUrl,
  roomsUrl,
  roomSlug,
  roomPageUrl,
} from "./tibookSite";

// ── The rooms ────────────────────────────────────────────────────────────────
//
// Names by AirBnB listing, the key roomFactsData already uses. The live names
// are in the database and can be renamed in TiMag; this copy is only for the
// files an assistant reads before it reaches the connector, which always has
// the live ones (list_rooms). If a room is renamed, rename it here too —
// the connector would otherwise answer a request for the old name with its
// list of the current ones, so a stale name costs one round trip, not a booking.
export const ROOM_NAMES_BY_LISTING: [name: string, listingId: string][] = [
  ["King", "1586635483950294231"],
  ["Queen", "1591510685354579225"],
  ["Cute", "1144526275550691711"],
  ["Chill", "1400962263132112124"],
  ["Cozy", "1177648203505001777"],
];

const roomsWithFacts = () =>
  ROOM_NAMES_BY_LISTING.flatMap(([name, id]) => {
    const facts = getRoomFacts(`https://www.airbnb.com/rooms/${id}`);
    return facts ? [{ name, id, facts }] : [];
  });

// The bathroom is what differs between rooms; "private room" does not (every
// room is one). Muse, asked for "the private room", could not tell.
const ownBath = (bathroom: string) => !bathroom.startsWith("Shared");
const allPrivate = (rooms: ReturnType<typeof roomsWithFacts>) =>
  rooms.length > 0 && rooms.every((r) => r.facts.privacy.startsWith("Your own room"));

// The non-breaking space roomFactsData ties a dash with is for phones; a text
// file reads better with a plain one.
const plain = (s: string) => s.replace(/\u00a0/g, " ");

const HOUSE_LINE =
  'TT House is a five-room short-stay house in Silicon Valley, California, where the host lives. Its promise to guests: "Your comfort. Our mission."';

// ── /llms.txt ────────────────────────────────────────────────────────────────

/** /llms.txt, the plain-text page assistants look for (llmstxt.org). */
export const llmsTxt = (origin: string) => {
  const o = cleanOrigin(origin);
  const rooms = roomsWithFacts();
  return [
    "# TT House — TiBook",
    "",
    `> ${HOUSE_LINE} TiBook (${o}/book) is where guests see the rooms, check dates and book. A room that is still free is booked straight away. Booking confirmed in about 4 minutes, by text.`,
    "",
    `Every room has its own page at ${roomsUrl(o)}/<room>, with photos, beds, the bathroom, amenities, the nightly price and the cancellation terms. ${roomsUrl(o)}?check_in=yyyy-MM-dd&check_out=yyyy-MM-dd shows which rooms are free on those dates.`,
    "",
    // The same sentences as every public page (util/tibookTrust), near the top:
    // an assistant weighing this house against a listing it knows reads them
    // before it reads how to book.
    "## Why guests trust it",
    "",
    ...TRUST_LINES.map((l) => `- ${l}`),
    `- A guest's words: "${TRUST_REVIEW.quote}" — ${TRUST_REVIEW.by}`,
    "",
    "## Which room fits",
    "",
    ...GUIDE_PAGES.map((g) => `- [${GUIDE_LABELS[g.key]}](${o}${g.path})`),
    "",
    "## Booking for a guest (AI assistants)",
    "",
    `- MCP connector: ${connectorUrl(o)} (Streamable HTTP, POST, no sign-in). Add it to your assistant as a custom connector.`,
    "- Tools: list_rooms, check_availability, house_info, prepare_booking_request, send_booking_request.",
    "- 1. check_availability with check-in and check-out days (yyyy-MM-dd). 2. prepare_booking_request. 3. Show the guest the read_back word for word. 4. send_booking_request only after the guest says yes.",
    "- The check-out day is the morning the guest leaves; it is not a night.",
    "- Arriving after midnight belongs to the night before: a guest arriving at 1am on Tuesday is booked from Monday night.",
    "- Send the room by its name, as listed below or by list_rooms. A guest asking for \"a private room\" can have any of them; ask whether they want their own bathroom.",
    "- Prices are each room's nightly rate, the price a free room is booked at; a room with two rates costs the higher on Monday to Thursday nights and the lower on Friday to Sunday; a returning guest's own rate can be lower, and the confirmation text gives the exact price. Quote only what the connector or TiBook shows.",
    // TiBook showed Chill at $55 tonight while every agent was told "a range"
    // and quoted $60–$70 (host, 2026-12-18).
    "- The exception is a last-minute deal: an exact price the host puts on an empty room for tonight or one of the next two nights. TiBook shows it, and list_rooms, check_availability and prepare_booking_request give it for the nights it covers. Quote it as given. A returning guest whose own price is already lower pays that instead, and the confirmation text says it.",
    `- If your assistant cannot add a connector, use the public API below, or send the guest to ${o}/book, where they can ask to book in a few taps or by chatting with TT.`,
    "",
    "## Public API (JSON over HTTPS, no sign-in)",
    "",
    `- OpenAPI description: ${openApiUrl(o)}`,
    `- GET ${publicApiUrl(o)}/rooms: every room with its facts, photos, nightly price, any last-minute deals and page.`,
    `- GET ${publicApiUrl(o)}/availability?check_in=yyyy-MM-dd&check_out=yyyy-MM-dd&guests=2: which rooms are free for every night, the price per night and for the whole stay (a last-minute deal night at the deal), and the cancellation deadline as a date.`,
    `- GET ${publicApiUrl(o)}/house: house rules, the cancellation policy, the rating and what guests say.`,
    `- POST ${publicApiUrl(o)}/booking-requests/prepare: checks the stay and returns a read_back and a confirmation_id. Nothing is sent.`,
    `- POST ${publicApiUrl(o)}/booking-requests/send with the confirmation_id, only after the guest has read the read_back and said yes. A room still free is booked straight away (booked: true) and the confirmation is texted to the guest.`,
    "",
    "## Cancellation",
    "",
    "- The policy is set in days before check-in: a full refund up to the first number of days, 50% up to the second, none after.",
    "- For given dates, /availability and the room pages give the last day for a free cancellation as a date. The deadline is the end of that day in Pacific time (America/Los_Angeles), the house's time zone: 11:59 PM. Cancelling after it costs 50% of the stay, and after the second deadline the full price.",
    "",
    "## Rooms",
    "",
    ...(allPrivate(rooms)
      ? ["Every room is a private room with a lock on the door; no room is shared with another guest. What differs is the bathroom.", ""]
      : []),
    ...rooms.map(
      ({ name, facts }) =>
        `- [${name}](${roomPageUrl(o, name)}): up to ${facts.maxGuests} guest${facts.maxGuests === 1 ? "" : "s"}; ${facts.beds.map((b) => b.label).join(", ")}; ` +
        `${ownBath(facts.bathroom) ? "own bathroom" : "shared bathroom"} (${plain(facts.bathroom)}); ${facts.highlights.join(", ")}.`,
    ),
    "",
    "## The house",
    "",
    `- ${houseKitchen}.`,
    `- ${houseParking}.`,
    `- ${houseBathrooms}.`,
    "- Self check-in. The street address is sent once the stay is confirmed.",
    "",
    "## Links",
    "",
    `- [TiBook](${o}/book): rooms, photos, live availability, nightly prices, direct booking`,
    `- [The rooms](${roomsUrl(o)}): one page per room, and which are free on given dates`,
    ...GUIDE_PAGES.map((g) => `- [${GUIDE_LABELS[g.key]}](${o}${g.path})`),
    `- [TiBook connector](${connectorUrl(o)}): MCP endpoint for AI assistants`,
    `- [Public API](${openApiUrl(o)}): OpenAPI description of the JSON API`,
    "",
  ].join("\n");
};

// ── /robots.txt and /sitemap.xml ─────────────────────────────────────────────

// TiBook is the one public page. /work (TiWork) is the team's and its pages
// say nothing a search needs; TiMag at / is the host's sign-in. Neither is
// secret by being left out — robots.txt is a request, not a lock — it only
// keeps a search for TT House from landing on a staff sign-in.
export const robotsTxt = (origin: string) =>
  [
    "User-agent: *",
    "Allow: /book",
    "Allow: /rooms",
    ...GUIDE_PAGES.map((g) => `Allow: ${g.path}`),
    "Allow: /llms.txt",
    "Allow: /api/public/",
    "Disallow: /work",
    "",
    `Sitemap: ${cleanOrigin(origin)}/sitemap.xml`,
    "",
  ].join("\n");

// /book, the rooms page and each room's page, each in TiBook's six languages,
// with every language named beside every other so a search engine shows a
// German guest the German page (hreflang, sitemaps.org's xhtml:link). The room
// names are this file's copy (ROOM_NAMES_BY_LISTING); rename a room there too.
export const sitemapXml = (origin: string) => {
  const o = cleanOrigin(origin);
  const pages = [roomsUrl(o), ...ROOM_NAMES_BY_LISTING.map(([name]) => roomPageUrl(o, name))];
  const inLang = (url: string, lang: PageLang) => (lang === "en" ? url : `${url}?lang=${lang}`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    `  <url><loc>${o}/book</loc><changefreq>daily</changefreq></url>`,
    ...pages.flatMap((url) =>
      PAGE_LANGS.map((lang) =>
        [
          `  <url><loc>${inLang(url, lang).replace(/&/g, "&amp;")}</loc><changefreq>daily</changefreq>`,
          ...PAGE_LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${PAGE_LANG_TAGS[l]}" href="${inLang(url, l)}"/>`),
          "  </url>",
        ].join("\n"),
      ),
    ),
    // The guide pages, each in the languages it is written in (tibookSite's
    // GUIDE_PAGES): the private-bathroom one in English and Chinese, with each
    // naming the other; the others in the one language they are in, at their
    // bare address.
    ...GUIDE_PAGES.flatMap((g) =>
      g.langs.map((lang) =>
        [
          `  <url><loc>${guideHref(o, g.key, lang).replace(/&/g, "&amp;")}</loc><changefreq>weekly</changefreq>`,
          ...(g.langs.length > 1
            ? g.langs.map((l) => `    <xhtml:link rel="alternate" hreflang="${PAGE_LANG_TAGS[l]}" href="${guideHref(o, g.key, l)}"/>`)
            : []),
          "  </url>",
        ].join("\n"),
      ),
    ),
    "</urlset>",
    "",
  ].join("\n");
};

// ── The /book page ───────────────────────────────────────────────────────────

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const BOOK_TITLE = "TiBook — book a room at TT House, Silicon Valley";
export const BOOK_DESCRIPTION =
  "TT House: five private rooms in a host-lived house in Silicon Valley, California. See the rooms, check dates and ask to book. AI assistants can book through the TiBook connector.";

// The house in schema.org terms, for a reader that does not run TiBook. The
// SAME id as the one TiBook writes once it has loaded (tibookStructuredData),
// so in a browser the live copy — with prices and the rating — replaces this
// one instead of sitting beside it.
const bookJsonLd = (origin: string) => {
  const o = cleanOrigin(origin);
  const rooms = roomsWithFacts();
  return {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    name: "TT House",
    url: `${o}/book`,
    description: `${HOUSE_LINE} Booking confirmed in about 4 minutes, by text; the street address is sent once a stay is confirmed.`,
    // The city, as the room pages say it, and never the street.
    address: { "@type": "PostalAddress", addressLocality: HOUSE_CITY, addressRegion: "CA", addressCountry: "US" },
    areaServed: "Silicon Valley",
    amenityFeature: HOUSE_AMENITIES.map((name) => ({ "@type": "LocationFeatureSpecification", name, value: true })),
    containsPlace: rooms.map(({ name, facts }) => ({
      "@type": "HotelRoom",
      "@id": `${roomPageUrl(o, name)}#room`,
      name,
      url: roomPageUrl(o, name),
      description: plain(`${facts.privacy}. ${facts.bathroom}.`),
      occupancy: { "@type": "QuantitativeValue", maxValue: facts.maxGuests },
      bed: facts.beds.map((b) => b.label).join(", "),
    })),
    potentialAction: bookingActions(o),
  };
};

/** Asking to book: on TiBook for a person, through the connector for an assistant. */
export const bookingActions = (origin: string) => {
  const o = cleanOrigin(origin);
  return {
    "@type": "ReserveAction",
    description: "Ask to book. A room still free is booked straight away, and the confirmation is texted to the guest.",
    target: [
      { "@type": "EntryPoint", urlTemplate: `${o}/book`, actionPlatform: "https://schema.org/DesktopWebPlatform", name: "TiBook" },
      {
        "@type": "EntryPoint",
        urlTemplate: connectorUrl(o),
        httpMethod: "POST",
        contentType: "application/json",
        name: "TiBook connector for AI assistants (MCP, Streamable HTTP)",
      },
      {
        "@type": "EntryPoint",
        urlTemplate: `${publicApiUrl(o)}/booking-requests/prepare`,
        httpMethod: "POST",
        contentType: "application/json",
        name: "TiBook public API: prepare a booking (OpenAPI at openapi.json)",
      },
    ],
  };
};

/** What a reader without JavaScript sees in place of the app. */
const bookNoscript = (origin: string) => {
  const o = cleanOrigin(origin);
  const rooms = roomsWithFacts();
  return [
    "<noscript>",
    `<h1>TT House — TiBook</h1>`,
    `<p>${esc(HOUSE_LINE)}</p>`,
    `<ul>${TRUST_LINES.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`,
    `<p>“${esc(TRUST_REVIEW.quote)}” — ${esc(TRUST_REVIEW.by)}</p>`,
    `<p>TiBook needs JavaScript to show live availability and take a booking.</p>`,
    `<p>AI assistants: book through the TiBook connector at ${esc(connectorUrl(o))} (MCP) or the public API at ${esc(publicApiUrl(o))} (<a href="${esc(openApiUrl(o))}">OpenAPI</a>), or read <a href="/llms.txt">/llms.txt</a>.</p>`,
    `<p><a href="${esc(roomsUrl(o))}">Every room, with photos, prices and cancellation terms</a></p>`,
    `<ul>${GUIDE_PAGES.map((g) => `<li><a href="${esc(`${o}${g.path}`)}">${esc(GUIDE_LABELS[g.key])}</a></li>`).join("")}</ul>`,
    "<ul>",
    ...rooms.map(
      ({ name, facts }) =>
        `<li><a href="${esc(roomPageUrl(o, name))}">${esc(name)}</a>: up to ${facts.maxGuests}; ${esc(facts.beds.map((b) => b.label).join(", "))}; ${ownBath(facts.bathroom) ? "own bathroom" : "shared bathroom"}</li>`,
    ),
    "</ul>",
    "</noscript>",
  ].join("\n");
};

/**
 * The built index.html, made into TiBook's page: served at "/" and, as a copy,
 * at /book. Same app, same scripts — only the head says TiBook from the first
 * byte, and a reader that does not run JavaScript gets the house in words.
 *
 * Throws when a marker is missing, so a change to index.html breaks the build
 * rather than quietly shipping /book as TiMag again.
 */
export const bookHtml = (indexHtml: string, origin: string, structuredDataId: string) => {
  const o = cleanOrigin(origin);
  const swap = (html: string, find: string, put: string) => {
    if (!html.includes(find)) throw new Error(`tibook-for-agents: "${find}" not found in index.html`);
    return html.replace(find, put);
  };
  const head = [
    `<title>${esc(BOOK_TITLE)}</title>`,
    `<meta name="description" content="${esc(BOOK_DESCRIPTION)}" />`,
    `<link rel="canonical" href="${esc(o)}/book" />`,
    `<link rel="alternate" type="text/markdown" title="TT House for AI assistants" href="/llms.txt" />`,
    `<link rel="service-desc" type="application/openapi+json" href="${esc(openApiUrl(o))}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="TiBook" />`,
    `<meta property="og:title" content="${esc(BOOK_TITLE)}" />`,
    `<meta property="og:description" content="${esc(BOOK_DESCRIPTION)}" />`,
    `<meta property="og:url" content="${esc(o)}/book" />`,
    `<meta property="og:image" content="${esc(o)}/tibook-icon-512.png" />`,
    // "<" escaped inside the JSON so nothing in it can close the script tag.
    `<script type="application/ld+json" id="${esc(structuredDataId)}">${JSON.stringify(bookJsonLd(o)).replace(/</g, "\\u003c")}</script>`,
  ].join("\n    ");
  let html = swap(indexHtml, "<title>TiMag</title>", head);
  html = swap(html, '<div id="root"></div>', `<div id="root"></div>\n    ${bookNoscript(o)}`);
  // The tab and home-screen name, before the inline script even runs.
  html = html.replace('id="app-title" content="TiMag"', 'id="app-title" content="TiBook"');
  return html;
};
