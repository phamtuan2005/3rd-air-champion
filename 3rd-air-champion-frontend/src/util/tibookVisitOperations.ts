import axios from "axios";
import { getToken } from "./authSession";
import { ConsentState, getConsent, readRememberedGuest } from "./guestConsent";
const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

/* ---- Guest side (TiBook): counting that someone opened it. No token. ---- */

const VISITOR_KEY = "tibookVisitorId";
// The shape the backend accepts. A stored value that is anything else (hand
// edited, truncated) is replaced rather than sent to be refused on every visit.
const VISITOR_ID = /^[A-Za-z0-9-]{8,64}$/;

type KeyValueStore = Pick<Storage, "getItem" | "setItem">;

// randomUUID only exists in a SECURE context — https or localhost. TiBook on a
// phone over the LAN (http://192.168.x.x:5173) is neither, and it threw there.
// getRandomValues has no such limit.
export const newVisitorId = (): string => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

// This device's visitor id: a random string it keeps for itself, and nothing
// else — no name, no phone. That is why it needs no ask like the remembered
// phone number does (see guestConsent): it cannot say who anyone is.
//
// Where storage is refused (some private windows) every visit gets a fresh id
// and so counts as a new person. Accepted; the alternative is not counting them.
export const visitorIdFrom = (
  store: KeyValueStore | null,
  make: () => string = newVisitorId,
): string => {
  try {
    const existing = store?.getItem(VISITOR_KEY);
    if (existing && VISITOR_ID.test(existing)) return existing;
    const id = make();
    store?.setItem(VISITOR_KEY, id);
    return id;
  } catch {
    return make();
  }
};

// Whose look counts: EVERYONE's, whoever they are.
//
// This first shipped skipping any device signed in to TiMag, on the reasoning
// that the host previewing TiBook is not a guest. The house wants the opposite
// and said so plainly -- "every access to TiBook will count, no matter who".
// Anh-Tuan and Cindy opened it on a desktop and a phone, saw nothing arrive, and
// that was the rule working as written. So there is deliberately NO login check
// here. Do not add one back to "clean up" the numbers.
//
// The one exception is not a person: `npm run dev` proxies /api to the
// PRODUCTION backend, so a developer's local reloads would land in the real
// numbers. Set VITE_COUNT_TIBOOK_VISITS_IN_DEV=true in .env.development.local
// when testing this against a local backend.
export const shouldCountVisit = ({
  dev,
  countInDev,
}: {
  dev: boolean;
  countInDev: boolean;
}): boolean => !dev || countInDev;

const safeStorage = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

// The last quarter-hour this page load reported. The server keeps one row per
// device per day anyway; this only saves the request when TiBook is brought
// back to the front for the tenth time in a few minutes.
//
// It was once a day. But the host reads the numbers in his OWN days, which the
// server works out from a row's first and latest look (visitLocalDays on the
// backend), so the latest look has to keep arriving: a phone that reported at
// 3 pm and came back at 9 pm would otherwise be missing from the evening. A
// quarter-hour because every time zone's midnight falls on one.
const REPORT_EVERY_MS = 15 * 60 * 1000;
let lastCountedSlot: number | null = null;

// A HIT is somebody opening TiBook (host, 2026-11-15: "#hits is as important as
// #visitors"). Every page load is one, since this starts empty each load. A
// page that was left open and brought back is one only after the same
// quarter-hour away: flicking to a text message and back is the same look, and
// counting it would make the number measure thumbs rather than interest.
export const isNewHit = (lastHitAt: number | null, now: number): boolean =>
  lastHitAt === null || now - lastHitAt >= REPORT_EVERY_MS;
let lastHitAt: number | null = null;

const readTimeZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return ""; // An old browser with no Intl zone: counted, as Unknown.
  }
};

// Which address the visit came in on: booktthouse.com, www.booktthouse.com or
// the old CloudFront one. All three are the same site and the same counter,
// and nothing said which until a phone seen on two of them counted as two
// first looks (Anh-Tuan, 2026-12-18). Sent from the page because the backend
// only sees CloudFront's own request to it, not the name the guest typed.
const siteHost = (): string => {
  try {
    return window.location.host;
  } catch {
    return "";
  }
};

const skippedHere = () =>
  !shouldCountVisit({
    dev: import.meta.env.DEV,
    countInDev: import.meta.env.VITE_COUNT_TIBOOK_VISITS_IN_DEV === "true",
  });

// The guest's number for a visit, and ONLY with their yes on file.
//
// The house wants to see which guests visit. A guest who agreed to TiBook
// remembering their number has agreed to be recognised; one who said no, or was
// never asked, has not, and their visit stays a count. This is the single place
// that decision is made, so no call site can send a number past it -- the same
// shape as rememberGuest, which callers may fire without checking first.
export const consentedPhone = (consent: ConsentState, phone: string): string =>
  consent === "allowed" ? phone.trim() : "";

// Fire and forget. Nothing a guest is doing waits on this, and a failure to
// count must never show them an error.
export const recordTiBookVisit = (hostId: string | undefined) => {
  if (!hostId) return;
  const now = Date.now();
  const slot = Math.floor(now / REPORT_EVERY_MS);
  const hit = isNewHit(lastHitAt, now);
  if (!hit && lastCountedSlot === slot) return;
  if (skippedHere()) return;
  lastCountedSlot = slot;
  const hitBefore = lastHitAt;
  if (hit) lastHitAt = now;

  // A returning guest who already said yes is named from their first look of
  // the day. Everyone else sends NO guestPhone at all -- not "" -- because ""
  // means "unlink", and an anonymous reload must never undo a link a guest
  // made earlier the same day.
  const phone = consentedPhone(getConsent(), readRememberedGuest().phone);

  axios
    .post(`${BACKEND_ENDPOINT}/tibook-visit`, {
      host: hostId,
      visitorId: visitorIdFrom(safeStorage()),
      timeZone: readTimeZone(),
      site: siteHost(),
      ...(phone ? { guestPhone: phone } : {}),
      // Still the same look: only keeping the row's latest moment fresh.
      ...(hit ? {} : { hit: false }),
    })
    .catch(() => {
      lastCountedSlot = null; // try again next time the page comes forward
      lastHitAt = hitBefore; // and it was not counted, so it is still owed
    });
};

// A guest has just said who they are, with their yes on file: tie TODAY's
// visit to them. Past the once-a-day guard on purpose -- today's anonymous look
// was already counted when the page opened, and without this a guest who agrees
// mid-visit would not appear until tomorrow.
export const linkTiBookVisitToGuest = (hostId: string | undefined, phone: string) => {
  const guestPhone = consentedPhone(getConsent(), phone);
  if (!hostId || !guestPhone || skippedHere()) return;
  axios
    .post(`${BACKEND_ENDPOINT}/tibook-visit`, {
      host: hostId,
      visitorId: visitorIdFrom(safeStorage()),
      timeZone: readTimeZone(),
      site: siteHost(),
      guestPhone,
      hit: false, // naming the look already counted, not a new one
    })
    .catch(() => {});
};

// "Not you?": the guest withdrew, so today's visit is no longer theirs. Earlier
// days keep the link they agreed to at the time; this stops it going forward.
export const unlinkTiBookVisitGuest = (hostId: string | undefined) => {
  if (!hostId || skippedHere()) return;
  axios
    .post(`${BACKEND_ENDPOINT}/tibook-visit`, {
      host: hostId,
      visitorId: visitorIdFrom(safeStorage()),
      timeZone: readTimeZone(),
      site: siteHost(),
      guestPhone: "",
      hit: false,
    })
    .catch(() => {});
};

/* ---- Host side (TiMag): reading the numbers. Behind the JWT gate. ---- */

export type SpanKey = "today" | "week" | "month" | "year" | "all";

export interface SeriesPoint {
  start: string; // yyyy-MM-dd, or yyyy-MM for a month
  visitors: number;
  hits: number;
  cameBack: number;
}

export interface SpanStats {
  key: SpanKey;
  label: string;
  from: string | null;
  to: string;
  visitors: number;
  // Times TiBook was opened. A day from before hits were counted (2026-11-15)
  // reads as one per visitor.
  hits: number;
  cameBack: number;
  // Null when there is nothing fair to compare with — see tibookVisitorStats.
  previousVisitors: number | null;
  previousHits: number | null;
  continents: { continent: string; visitors: number }[];
  // Guests who let TiBook remember them. `name` comes from the house's own guest
  // records; null for a number nobody has booked under yet.
  guests: { phone: string; name: string | null; days: number; lastDay: string }[];
  seriesUnit: "day" | "month" | null;
  series: SeriesPoint[];
}

export interface TiBookVisitorStats {
  since: string | null;
  today: string;
  spans: SpanStats[];
}

// The reader's zone goes with the request so the server counts in the reader's
// days: counted in UTC, "Today" turned over at 4 pm in California.
export const fetchTiBookVisitorStats = async (): Promise<TiBookVisitorStats> => {
  const response = await axios.get(`${BACKEND_ENDPOINT}/tibook-stats`, {
    headers: { Authorization: `Bearer ${getToken()}` },
    params: { tz: readTimeZone() },
  });
  // CloudFront answers some failures with index.html and a 200 (see
  // authenticateJWT). Without this the modal would try to draw a web page.
  if (!Array.isArray(response.data?.spans)) {
    throw new Error("The visitor numbers did not come back");
  }
  return response.data;
};

/* ---- Who else may read the numbers (TiMag) — a guest helping develop TiBook ---- */

export interface StatsGrant {
  guestId: string;
  name: string;
  grantedAt: string;
  grantedBy: string;
}

const authed = () => ({ headers: { Authorization: `Bearer ${getToken()}` } });

export const fetchTiBookStatsGrants = async (): Promise<StatsGrant[]> => {
  const response = await axios.get(`${BACKEND_ENDPOINT}/tibook-stats-access`, authed());
  if (!Array.isArray(response.data)) throw new Error("The list did not come back");
  return response.data;
};

// `confirm: true` is what the server checks for — TiMag only sends it from the
// second, separate click. The code comes back this once and is never stored.
export const grantTiBookStats = async (guestId: string): Promise<{ name: string; code: string }> => {
  const response = await axios.post(`${BACKEND_ENDPOINT}/tibook-stats-access`, { guestId, confirm: true }, authed());
  if (typeof response.data?.code !== "string") throw new Error("No code came back");
  return response.data;
};

export const revokeTiBookStats = async (guestId: string): Promise<void> => {
  await axios.delete(`${BACKEND_ENDPOINT}/tibook-stats-access/${guestId}`, authed());
};

/* ---- The guest with access reading them (TiBook). No token: the code is the proof. ---- */

export interface ViewerStats extends TiBookVisitorStats {
  viewer: string;
}

// The viewer's code, remembered on this device so the numbers open straight
// away next time. Here rather than in StatsViewerGate because "Not you?" in
// Your Bookings forgets it too: the next person on the device is not the one
// the host gave it to.
const STATS_CODE_KEY = "tiBookStatsCode";
export const readStatsCode = (): string => {
  try {
    return localStorage.getItem(STATS_CODE_KEY) ?? "";
  } catch {
    return "";
  }
};
export const saveStatsCode = (code: string) => {
  try {
    if (code) localStorage.setItem(STATS_CODE_KEY, code);
    else localStorage.removeItem(STATS_CODE_KEY);
  } catch {
    // Not remembered: they type it again next time.
  }
};

// Whether the guest Your Bookings recognised was given access — only decides
// whether to SHOW the way in. The code is still asked for and checked. Any
// failure reads as "no": the host's /book?stats link still works without it.
export const fetchHasStatsAccess = async (host: string, phone: string): Promise<boolean> => {
  try {
    const response = await axios.post(`${BACKEND_ENDPOINT}/tibook-stats-viewer/has-access`, { host, phone });
    return response.data?.hasAccess === true;
  } catch {
    return false;
  }
};

// "wrong" = the server said no (401); anything else is the connection, and the
// saved code is kept — the same split TiWork makes for its access codes.
export const fetchTiBookStatsAsViewer = async (code: string): Promise<ViewerStats> => {
  try {
    const response = await axios.post(`${BACKEND_ENDPOINT}/tibook-stats-viewer`, { code, tz: readTimeZone() });
    if (!Array.isArray(response.data?.spans)) throw new Error("unreachable");
    return response.data;
  } catch (err: any) {
    const status = err?.response?.status;
    throw new Error(status === 401 ? "wrong" : status === 429 ? "slow" : "unreachable");
  }
};

// The viewer code as it is typed: capitals, a dash put in after each group of
// four as soon as the group is complete, and nothing past the twelfth
// character -- the shape tibookStatsAccessRoute hands out (KXQ7-MP4R-T9WZ).
// The guest never types a dash or counts characters; a pasted code, with
// dashes or without, comes out the same.
//
// `deleting` holds back the trailing dash: put back on every keystroke, it
// would make Backspace on "KXQ7-" a key that does nothing.
export const STATS_CODE_LENGTH = 12;
const STATS_CODE_GROUP = 4;
export const formatStatsCode = (typed: string, deleting = false): string => {
  const chars = typed.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, STATS_CODE_LENGTH);
  const grouped = (chars.match(new RegExp(`.{1,${STATS_CODE_GROUP}}`, "g")) ?? []).join("-");
  const groupDone = chars.length > 0 && chars.length % STATS_CODE_GROUP === 0 && chars.length < STATS_CODE_LENGTH;
  return groupDone && !deleting ? grouped + "-" : grouped;
};
