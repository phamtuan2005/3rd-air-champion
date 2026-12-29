// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/tibookSite.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

// TiBook's public address, in ONE place for the frontend build AND the backend.
//
// Everything that tells a search engine or an AI assistant where TiBook lives
// reads it from here: /book's canonical link, llms.txt, robots.txt,
// sitemap.xml, the public room pages (backend route/roomPagesRoute) and the
// public API's own description (backend route/publicApiRoute). The backend gets
// this file through scripts/sync-cleaning-rule.js, as it gets the room facts,
// so the two cannot come to name different addresses.
//
// Why a guest's assistant found Airbnb and not TiBook (Anh-Tuan, 2026-12-17):
// the only address was the CloudFront one, d1f5i4gx320d8t.cloudfront.net. It
// says nothing about the house, and nothing on it could be read as a page
// about a room. Moving to a domain of the house's own is ONE line: set
// TIBOOK_ORIGIN below to "https://<the domain>", then build and deploy both
// apps. Every page names the domain as the real one (the canonical link), and
// since 2026-12-19 the CloudFront address and www. send TiBook's pages to it
// (cloudfront/tibook-domain-redirect.js, which writes the domain out again and
// is tested against this one).
//
// Written here rather than left to a build variable, because the build that
// ships is `npm run deploy` on the host's machine, and a forgotten variable
// would put a placeholder in /book's canonical link, telling search engines
// the real page is a copy of one that does not exist. TIBOOK_PUBLIC_ORIGIN still
// overrides it, for trying a domain before committing it (frontend build,
// backend .env).
//
// booktthouse.com, Anh-Tuan's (bought 2026-12-18 at Porkbun, the registrar
// only; the site stays on CloudFront). The bare domain is the address and
// www. is a second name for it: one spelling for every canonical link and
// sitemap entry, and the shorter one is what a guest types. Live only once
// CloudFront answers for it (TIBOOK.md), because the backend's texts to
// guests link here too.
export const TIBOOK_ORIGIN = "https://booktthouse.com";

// `.example` is a reserved name that never resolves; the build warns if the
// address is ever set to one (vite.config.ts).
export const PLACEHOLDER_ORIGIN = "https://tibook-domain.example";

export const isPlaceholderOrigin = (origin: string) => /\.example(?:[:/]|$)/.test(origin);

// IndexNow: how TiBook tells Bing, Yandex and the other engines that share it
// that a page is new or changed, instead of waiting for them to crawl. The
// engine checks that the sender owns the site by reading this key back from
// /<key>.txt on the same address, which the build writes (vite.config.ts).
// Not a secret: it is published at that address by design, and all it allows
// is asking an engine to look at this site's own pages. A new domain needs
// no new key; the file goes wherever TIBOOK_ORIGIN points. Sent by
// `npm run indexnow` after a deploy (indexnow.mjs). Google doesn't take
// IndexNow; it reads the sitemap through Search Console (TIBOOK.md).
export const INDEXNOW_KEY = "df1f0233378f2565c77db2b4ef18839c";

/** "https://host" with no trailing slash, whatever was typed. */
export const cleanOrigin = (origin: string | undefined) => (origin?.trim() || TIBOOK_ORIGIN).replace(/\/+$/, "");

// The connector, through the same /api path the site's own calls use. Assistants
// only accept a connector over HTTPS on a real domain, which is why it is the
// site's address and not the backend's own (http, a bare IP).
export const connectorUrl = (origin: string) => `${cleanOrigin(origin)}/api/assistant/mcp`;

// The public, read-mostly API for agents that do not speak MCP (backend
// route/publicApiRoute): rooms, availability with prices and the cancellation
// deadline, and the same two-step booking request the connector sends.
export const publicApiUrl = (origin: string) => `${cleanOrigin(origin)}/api/public/v1`;
export const openApiUrl = (origin: string) => `${publicApiUrl(origin)}/openapi.json`;

// The public room pages, served by the backend so the price and the
// cancellation terms on them are the live ones. /rooms is a CloudFront path
// that has to be pointed at the backend, like /api (TIBOOK.md, "A domain of
// its own").
export const roomsUrl = (origin: string) => `${cleanOrigin(origin)}/rooms`;

/**
 * A room's name as it appears in its page's address: "King" → "king",
 * "Chill Chill" → "chill-chill". Lower case, ASCII, dashes, so the address
 * reads the same typed, spoken or pasted.
 */
export const roomSlug = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const roomPageUrl = (origin: string, roomName: string) => `${roomsUrl(origin)}/${roomSlug(roomName)}`;

// ── Guide pages ──────────────────────────────────────────────────────────────
//
// Pages that answer the guest who does not know TT House exists yet
// (Anh-Tuan, 2026-12-17, "Generic discovery"). A search for TT House or
// TiBook by name found TiBook; a search for "private room private bathroom
// Milpitas book direct", in English or in Chinese, found the house's own
// Airbnb listing and never TiBook, because nothing TiBook served used those
// words — the room pages say a room's name, not the question a guest types.
// Each guide page answers one such guest and then links to the rooms that fit.
//
// Served by the backend (route/guidePagesRoute) like /rooms, for the same
// reason: they quote the live price range and cancellation terms.
//
// Under /rooms/, not at the site's root. They were at the root first, each to
// be its own CloudFront behavior, and the house's CloudFront plan stopped at
// five behaviors (2026-12-18), the five already in use. Under /rooms/ the
// existing /rooms* behavior carries them; the words a guest searched for are
// still the address, one folder down.
//
// `langs` is what each is written in. The private-bathroom page has Chinese
// because the Chinese search was tested and lost; the others are English
// until TiMag's visitor numbers show a demand for more. The first language is
// the one the bare address is in, so /rooms/zh/milpitas-minsu, which exists
// only in Chinese, needs no ?lang=zh behind it.
//
// The last two are from the host's spec of 2026-12-29: the guest working at
// Samsung, Cisco or Nvidia, and the one searching for a 民宿 (minsu, a room in
// a host's own house), a word the private-bathroom page's Chinese never uses.
export const GUIDE_PAGES = [
  { key: "privateBathroom", path: "/rooms/milpitas-private-room-private-bathroom", langs: ["en", "zh"] },
  { key: "greatMall", path: "/rooms/near-great-mall-milpitas-bart", langs: ["en"] },
  { key: "workStays", path: "/rooms/engineers-nurses-silicon-valley", langs: ["en"] },
  { key: "techCompanies", path: "/rooms/near-samsung-cisco-nvidia-milpitas", langs: ["en"] },
  { key: "minsu", path: "/rooms/zh/milpitas-minsu", langs: ["zh"] },
] as const;

export type GuideKey = (typeof GUIDE_PAGES)[number]["key"];

export const guidePage = (key: GuideKey) => GUIDE_PAGES.find((g) => g.key === key)!;

/** The language a guide shows a reader who asked for `lang`: theirs if it is written in it. */
export const guideLang = (key: GuideKey, lang: string): string => {
  const langs = guidePage(key).langs as readonly string[];
  return langs.includes(lang) ? lang : langs[0];
};

/** A guide's address in the reader's language, where it has one. */
export const guideHref = (origin: string, key: GuideKey, lang: string) => {
  const g = guidePage(key);
  const written = guideLang(key, lang);
  const url = `${origin.replace(/\/+$/, "")}${g.path}`;
  return written === g.langs[0] ? url : `${url}?lang=${written}`;
};
