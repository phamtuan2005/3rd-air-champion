import { LISTING_ROOMS, roomOfListing } from "../shared/generated/util/airbnbReservation";
import { guestsFromAlias, tidyAlias } from "../shared/generated/util/airbnbAlias";
import { guestsInWords } from "./guestsInWords";

// What an alert from AirBnB says (host, 2026-12-24: "Any AirBnB alert should
// come to TiMag and TiMag should check what's going on"). Reading only; what
// TiMag does about it is util/airbnbAlerts.
//
// Two ways in, one reader:
//
//  - the AirBnB APP's notification, passed on by the phone's "AirBnB app
//    alerts" macro as labelled parts:
//
//      Airbnb app
//      @@title Dec 24 – 25 • Opens to the yard • Smart toilet • Best …: Sam
//      @@text Just staying for a day
//      @@big …
//
//  - AirBnB's TEXT MESSAGE, passed on as it is.
//
// The one rule that matters: a guest's own words are never read as AirBnB's.
// A message's room and dates come from the title, which AirBnB writes. What the
// guest typed ("is my reservation confirmed?") decides neither those nor what
// kind of alert it is, so nobody can write a stay onto the calendar. The one
// thing read from it is how many are coming, when said plainly ("just me"),
// because AirBnB's alert does not say (host, 2026-12-30; util/guestsInWords).

export type AlertKind = "booked" | "request" | "cancelled" | "change" | "message" | "other";

export interface AirbnbAlert {
  /** "app" for the app's notification, "text" for a text message. */
  from: "app" | "text";
  kind: AlertKind;
  /** First line worth showing the host. */
  title: string;
  /** The rest: for a message, the guest's own words. */
  body: string;
  guest: string;
  /** How many are coming, as AirBnB says or else the guest in plain words; 0 when neither does. */
  guests: number;
  startDate: string; // yyyy-MM-dd, "" when not said
  nights: number; // 0 when not said
  /** The listing's name up to its first bullet, "" when not said. */
  listing: string;
  /** The room that name means, "" when TiMag does not know it. */
  roomName: string;
  code: string;
}

const DAY_MS = 86_400_000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = String.raw`(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]{0,6}\.?`;
const DASH = String.raw`\s*(?:[–—-]|to|until)\s*`;
// "Dec 24 – 25", "Dec 30 – Jan 2", "Jan 5 – 7, 2027".
const RANGE = new RegExp(String.raw`\b${MONTH}\s+(\d{1,2})(?:,\s*(\d{4}))?${DASH}(?:${MONTH}\s+)?(\d{1,2})\b(?:,\s*(\d{4}))?`, "i");
const ONE_DAY = new RegExp(String.raw`\b${MONTH}\s+(\d{1,2})\b(?:,\s*(\d{4}))?`, "i");
const NIGHTS = /\b(\d{1,2})[\s-]nights?\b/i;

const ms = (y: number, m: number, d: number) => {
  const t = Date.UTC(y, m, d);
  // Feb 30 rolls over to March; that is not a date anyone wrote.
  return new Date(t).getUTCDate() === d ? t : NaN;
};
const key = (t: number) => new Date(t).toISOString().slice(0, 10);

// AirBnB leaves the year out for a stay in this one. The nearest is taken, a
// little behind today or up to a year ahead: on Jan 1 a guest already in the
// house since Dec 31 is still writing about "Dec 31 – Jan 2".
const BEHIND_DAYS = 60;
const startOf = (month: number, day: number, year: number | undefined, today: string) => {
  if (year) return ms(year, month, day);
  const now = Date.parse(`${today}T00:00:00Z`);
  const y = new Date(now).getUTCFullYear();
  for (const guess of [y - 1, y, y + 1]) {
    const t = ms(guess, month, day);
    if (t >= now - BEHIND_DAYS * DAY_MS) return t;
  }
  return NaN;
};

/** The stay's dates in a line of AirBnB's own words. Exported for tests. */
export const readDates = (line: string, today: string): { startDate: string; nights: number } => {
  const none = { startDate: "", nights: 0 };
  const said = Number(line.match(NIGHTS)?.[1] ?? 0);
  const r = line.match(RANGE);
  if (r) {
    const m1 = MONTHS.indexOf(r[1].slice(0, 3).toLowerCase());
    const m2 = r[4] ? MONTHS.indexOf(r[4].slice(0, 3).toLowerCase()) : m1;
    const endYear = r[6] ? Number(r[6]) : undefined;
    const startYear = r[3] ? Number(r[3]) : endYear !== undefined ? (m2 < m1 ? endYear - 1 : endYear) : undefined;
    const start = startOf(m1, Number(r[2]), startYear, today);
    if (Number.isNaN(start)) return none;
    const y = new Date(start).getUTCFullYear();
    const end = ms(m2 < m1 ? y + 1 : y, m2, Number(r[5]));
    const nights = Math.round((end - start) / DAY_MS);
    return nights >= 1 && nights <= 366 ? { startDate: key(start), nights } : { startDate: key(start), nights: 0 };
  }
  const d = line.match(ONE_DAY);
  if (!d) return none;
  const start = startOf(MONTHS.indexOf(d[1].slice(0, 3).toLowerCase()), Number(d[2]), d[3] ? Number(d[3]) : undefined, today);
  // Never a length that was not said: one night is the likeliest and a guess.
  return Number.isNaN(start) ? none : { startDate: key(start), nights: said };
};

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

const REST = /\s*(?:…|\.\.\.)\s*$/;
/** The listing named in a line of AirBnB's own words, and the room it means. */
export const readListing = (line: string): { listing: string; roomName: string } => {
  const parts = line.split(/\s*[•·]\s*/).map((p) => squash(p).replace(REST, ""));
  for (const p of parts) {
    const room = roomOfListing(p);
    if (room) return { listing: p, roomName: room };
  }
  // In a sentence: "… arrives Jan 4 at Balcony + private bath". Longest name
  // first, because Cute's ("Private bath") is the end of Queen's.
  const lower = squash(line).toLowerCase();
  const named = Object.keys(LISTING_ROOMS)
    .sort((a, b) => b.length - a.length)
    .find((n) => lower.includes(n));
  if (named) return { listing: named.charAt(0).toUpperCase() + named.slice(1), roomName: LISTING_ROOMS[named] };
  const plain = squash(line).match(/\b([A-Z][a-z]+) room\b/);
  if (plain) return { listing: plain[0], roomName: plain[1] };
  return { listing: "", roomName: "" };
};

const NAME = String.raw`(\p{Lu}[\p{L}.'’-]*(?:\s\p{Lu}[\p{L}.'’-]*){0,3}(?:\s+group\s+of\s+\d+)?)`;
const WHO = [
  new RegExp(String.raw`${NAME}\s+(?:arrives|is arriving|is coming|is checking in|checks in|will (?:arrive|be arriving|check in)|(?:has |have |just |instantly |instant )*booked|wants to (?:book|stay)|(?:has )?(?:requested|asked) to|(?:has )?cancel)`, "u"),
  new RegExp(String.raw`(?:from|by|for|with)\s+${NAME}(?=[\s,.!:;(]|$)`, "u"),
];
// Words that open AirBnB's own sentences with a capital and are nobody's name.
const NOT_A_NAME = /^(airbnb|reservation|booking|reminder|upcoming|trip|stay|check|new|your|you|a|the|guest|request|pending|confirmed|host|hosting|instant|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|king|queen|cute|chill|cozy|quiet|gorgeous|balcony|private|opens)\b/i;
const readGuest = (line: string) => {
  // Every match, not only the first: "Reservation canceled. Sam cancelled …"
  // opens with a word that is no name and hid the one that is.
  for (const re of WHO)
    for (const m of line.matchAll(new RegExp(re.source, "gu")))
      if (!NOT_A_NAME.test(m[1])) return squash(m[1]).replace(/[.-]+$/, "");
  return "";
};

const CODE = /\b(HM[A-Z0-9]{8})\b/;

// AirBnB's own sentences. Judged on the START of a line AirBnB wrote, never on
// words found somewhere inside one. The wording of AirBnB's booking alert has
// not been seen yet, only described; what this does not recognise becomes
// "other" and is still checked against AirBnB's calendar.
const OPENS = String.raw`^(?:airbnb:?\s*)?(?:🎉\s*)?(?:you(?:['’]ve| have)?\s+(?:got |have )?(?:a |an )?)?`;
const CANCELLED = new RegExp(String.raw`${OPENS}(?:(?:new )?(?:reservation|booking|trip)\s+(?:was |is |has been )?cancel|cancel(?:l)?(?:ed|ation)\b(?!\s+polic))`, "i");
const CHANGE = new RegExp(String.raw`${OPENS}(?:(?:reservation|booking|trip)\s+(?:change|alter|update|modif)|(?:request to )?(?:change|alter)|alteration|change request)`, "i");
const REQUEST = new RegExp(String.raw`${OPENS}(?:new |pending:?\s*)*(?:(?:reservation|booking|trip)\s+request|request to book|inquiry|enquiry|pre-?approv)`, "i");
const BOOKED = new RegExp(
  String.raw`${OPENS}(?:new )?(?:confirmed )?(?:instant )?(?:(?:reservation|booking)\s+(?:is |has been )?(?:confirmed|booked)|confirmed (?:reservation|booking)|new (?:reservation|booking)\b(?!\s+request)|instant book)`,
  "i",
);
const VERBS: [RegExp, AlertKind][] = [
  [/^(?:has )?cancel/i, "cancelled"],
  [/^(?:wants|(?:has )?(?:requested|asked)) to (?:book|stay|reserve)/i, "request"],
  [/^(?:wants|(?:has )?(?:requested|asked)) to (?:change|alter|modify)/i, "change"],
  [/^(?:has |just |instantly |instant )*booked\b/i, "booked"],
];

const kindOf = (line: string): AlertKind | null => {
  const l = squash(line);
  if (CANCELLED.test(l)) return "cancelled";
  if (CHANGE.test(l)) return "change";
  if (REQUEST.test(l)) return "request";
  if (BOOKED.test(l)) return "booked";
  // "Sam wants to book …": a name, then what they did.
  const m = l.replace(/^airbnb:?\s*/i, "").match(new RegExp(`^${NAME}\\s+(.*)$`, "u"));
  if (m && !NOT_A_NAME.test(m[1])) for (const [re, kind] of VERBS) if (re.test(m[2])) return kind;
  return null;
};

// ── the app's notification ──────────────────────────────────────────────────

export const APP_ALERT = /^\s*airbnb app\b/i;
const LABELS = ["title", "text", "big", "lines", "sub"] as const;
type Part = (typeof LABELS)[number];

/** The macro's labelled parts. Each label counts once, in order, so a guest cannot write one. */
const partsOf = (raw: string): Record<Part, string> => {
  const out: Record<Part, string> = { title: "", text: "", big: "", lines: "", sub: "" };
  const at: { part: Part; from: number; start: number }[] = [];
  let pos = 0;
  // Title and text from the front; the rest from the back, where the macro put
  // them, since only the guest's words sit in between.
  for (const part of ["title", "text"] as Part[]) {
    const i = raw.indexOf(`@@${part}`, pos);
    if (i < 0) continue;
    at.push({ part, start: i, from: i + part.length + 2 });
    pos = i + 1;
  }
  let end = raw.length;
  const back: typeof at = [];
  for (const part of ["sub", "lines", "big"] as Part[]) {
    const i = raw.lastIndexOf(`@@${part}`, end - 1);
    if (i < pos) continue;
    back.unshift({ part, start: i, from: i + part.length + 2 });
    end = i;
  }
  const all = [...at, ...back];
  all.forEach((a, n) => {
    const value = raw.slice(a.from, all[n + 1]?.start ?? raw.length).trim();
    // MacroDroid leaves a word it does not know as it was typed.
    out[a.part] = /^[[{]\w+[\]}]$/.test(value) ? "" : value;
  });
  return out;
};

const EMPTY = { guest: "", guests: 0, startDate: "", nights: 0, listing: "", roomName: "", code: "" };

const named = (name: string) => {
  const said = guestsFromAlias(name);
  return { guest: tidyAlias(name), guests: said?.exact ? said.count : 0 };
};

/** A guest's message: who wrote it, and how many are coming. AirBnB's own number goes first. */
const written = (name: string, body: string) => {
  const n = named(name);
  return { ...n, guests: n.guests || guestsInWords(body) };
};

const readApp = (raw: string, today: string): AirbnbAlert => {
  const p = partsOf(raw);
  const words = p.big.length > p.text.length ? p.big : p.text;
  const title = squash(p.title);

  // A guest's message: "Dec 24 – 25 • Opens to the yard • … " and their name.
  // Decided first, so nothing they wrote is ever taken for AirBnB's words.
  const dates = title.match(RANGE);
  // Or the name first, "Nadia: Dec 31 …": phones differ in how they join the
  // two. Only a name, never "Reservation confirmed • Dec 31 …".
  const before = dates?.index ? title.slice(0, dates.index).match(new RegExp(`^${NAME}\\s*[:•·|–—-]\\s*$`, "u")) : null;
  const ahead = before && !NOT_A_NAME.test(before[1]) && !kindOf(before[1]) ? before[1] : "";
  if (dates && (dates.index === 0 || ahead) && /[•·]/.test(title.slice(dates.index))) {
    // Android writes a conversation's title as "<title>: <who wrote>".
    const cut = title.lastIndexOf(": ");
    const tail = cut > 0 ? title.slice(cut + 2) : "";
    const inTitle = !ahead && tail && !/[•·]/.test(tail) && tail.length <= 40 ? tail : "";
    const head = (inTitle ? title.slice(0, cut) : title).slice(dates.index);
    const LEAD = new RegExp(`^${NAME}:\\s+`, "u");
    const lead = ahead || inTitle ? null : words.match(LEAD);
    const who = ahead || inTitle || (lead?.[1] ?? p.lines.match(LEAD)?.[1] ?? "");
    const listed = readListing(head.replace(RANGE, ""));
    const first = head.split(/\s*[•·]\s*/)[1] ?? "";
    const body = (lead ? words.slice(lead[0].length) : words).trim();
    return {
      ...EMPTY,
      from: "app",
      kind: "message",
      title,
      body,
      ...written(who, body),
      ...readDates(head, today),
      ...(listed.roomName ? listed : { listing: squash(first).replace(REST, ""), roomName: "" }),
    };
  }

  const kind = kindOf(title) ?? (/^airbnb$/i.test(title) || !title ? kindOf(words) : null);
  if (kind) {
    const all = `${title}\n${words}`;
    return {
      ...EMPTY,
      from: "app",
      kind,
      title,
      body: words.trim(),
      ...named(readGuest(title) || readGuest(squash(words))),
      ...readDates(squash(all), today),
      ...readListing(squash(all)),
      code: all.match(CODE)?.[1] ?? "",
    };
  }
  // A bare name over some words is a guest writing, on a phone that shows the
  // conversation without its dates.
  if (new RegExp(`^${NAME}$`, "u").test(title) && !NOT_A_NAME.test(title) && title.split(" ").length <= 3)
    return { ...EMPTY, from: "app", kind: "message", title, body: words.trim(), ...written(title, words) };
  return { ...EMPTY, from: "app", kind: "other", title: title || squash(words).slice(0, 120), body: title ? words.trim() : "" };
};

// Android wraps names in invisible direction marks when it builds a title.
const MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/**
 * Reads an alert. `today` is the house's today, yyyy-MM-dd. `fromApp`: it came
 * to the app macro's own address (?from=app). Without it, words that LOOK like
 * the app's are still a text: anyone can text the host's phone, and only the
 * app's alerts may put a stay on the calendar by themselves (util/airbnbAlerts).
 */
export const readAirbnbAlert = (text: string, today: string, fromApp = false): AirbnbAlert => {
  const raw = text.replace(MARKS, "");
  if (fromApp && APP_ALERT.test(raw)) return readApp(raw, today);
  const line = squash(raw);
  const kind = kindOf(line);
  const says = line.replace(/^airbnb:?\s*/i, "");
  if (!kind) return { ...EMPTY, from: "text", kind: "other", title: says.slice(0, 120), body: says.length > 120 ? says : "" };
  return {
    ...EMPTY,
    from: "text",
    kind,
    title: says.slice(0, 120),
    body: says.length > 120 ? says : "",
    ...named(readGuest(says)),
    ...readDates(says, today),
    ...readListing(says),
    code: says.match(CODE)?.[1] ?? "",
  };
};
