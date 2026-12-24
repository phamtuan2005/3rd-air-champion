// Whose payment is this, and what does it pay for?
//
// It started as only ever a SUGGESTION the host tapped to confirm: marking a
// stay paid switches on its door-code reminder (util/reminderPhone leaves held
// stays out). Host, 2026-12-24, after the first days of right matches: "the
// money goes into my pocket", and what matters is the name and the total. So
// when the NAME fits and the TOTAL comes within AUTO_TOLERANCE, it confirms
// itself (confirmsItself). The door code still goes only to the phone on the
// booking, never to whoever paid. Anything not plain is said to be not plain,
// never guessed, and waits for the tap.

export interface HeldStay {
  id: string; // the booking row on the stay's first night
  room: string;
  start: string; // yyyy-MM-dd
  nights: number;
  owed: number;
}
export interface HeldGuest {
  id: string;
  name: string;
  /** What the host calls them, when that is not the name on file. */
  alias?: string;
  phone: string;
  stays: HeldStay[];
  /** Earlier payments of theirs that did not cover a stay yet. */
  partPaid: number;
}
export interface PaymentToMatch {
  payer: string;
  amount: number;
  note: string;
}
/**
 * Something a payer may be paying for that is NOT on hold, so it cannot be
 * confirmed from here: a request nobody has answered yet, or a stay already
 * marked paid.
 */
export interface KnownStay {
  kind: "request" | "paid";
  /** "" for a request from a phone that is not on the guest list. */
  guestId: string;
  name: string;
  alias?: string;
  room: string;
  start: string; // yyyy-MM-dd
  nights: number;
  total: number;
}
export interface Suggestion {
  guestId: string;
  /** Why this guest: told before, the name fits, only the first name, part of the name, only the amount. */
  why: "remembered" | "name" | "first-name" | "partly" | "amount";
  stayIds: string[];
  /** exact: pays those stays in full. short / over: it does not come out even. choose: several ways. */
  fit: "exact" | "short" | "over" | "choose";
}

const cents = (n: number) => Math.round(n * 100);
const words = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
export const payerKey = (payer: string) => words(payer).join(" ");

/** 2: first and last name agree. 1: only one name to go on. 0: no. */
export const nameFit = (guest: string, payer: string): 0 | 1 | 2 => {
  const g = words(guest);
  const p = words(payer);
  if (g.length === 0 || p.length === 0) return 0;
  const shared = new Set(g.filter((w) => w.length > 1 && p.includes(w))).size;
  if (shared >= 2) return 2;
  // "Mitt" in TiMag, "Mitt Doe" at the bank: likely, but a first name is
  // shared by many people. Two last names that differ are two people.
  return shared === 1 && (g.length === 1 || p.length === 1) ? 1 : 0;
};

/**
 * How well a payer fits somebody, by the name or the alias on file:
 *  3  first and last name agree
 *  2  only one name to go on
 *  1  one name, and an initial that agrees: "Jane R" and "Jane Roe"
 *  0  no
 */
const personFit = (g: { name: string; alias?: string }, payer: string): 0 | 1 | 2 | 3 => {
  let best: 0 | 1 | 2 | 3 = 0;
  for (const name of [g.name, g.alias ?? ""]) {
    const fit = nameFit(name, payer);
    const now = fit === 2 ? 3 : fit === 1 ? 2 : initialFits(name, payer) ? 1 : 0;
    if (now > best) best = now;
  }
  return best;
};
const initialFits = (a: string, b: string): boolean => {
  const agree = (short: string[], long: string[]) => {
    const names = short.filter((w) => w.length > 1);
    const initials = short.filter((w) => w.length === 1);
    const rest = long.filter((w) => !names.includes(w));
    return names.length > 0 && initials.length > 0 && names.every((w) => long.includes(w)) && initials.every((i) => rest.some((w) => w[0] === i));
  };
  return agree(words(a), words(b)) || agree(words(b), words(a));
};
/** The same first name with something else after it: "Jane Nurse", "Jane Smith". */
const sameFirstName = (g: { name: string; alias?: string }, payer: string): boolean => {
  const first = words(payer)[0] ?? "";
  return first.length > 1 && [g.name, g.alias ?? ""].some((n) => words(n)[0] === first);
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "MM-dd" of each date a payer wrote in the note ("JAN 10 TT HOUSE", "1/10"). */
export const datesInNote = (note: string): string[] => {
  const out: string[] = [];
  const add = (m: number, d: number) => {
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) out.push(`${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  };
  for (const m of note.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{1,2})\b/gi))
    add(MONTHS.indexOf(m[1].toLowerCase()) + 1, Number(m[2]));
  for (const m of note.matchAll(/\b(\d{1,2})\/(\d{1,2})\b/g)) add(Number(m[1]), Number(m[2]));
  return out;
};

const sum = (stays: HeldStay[]) => stays.reduce((s, x) => s + cents(x.owed), 0);

/** Which of a guest's stays `money` cents pays for. */
const pickStays = (stays: HeldStay[], money: number, note: string): { stayIds: string[]; fit: Suggestion["fit"] } => {
  const ids = (xs: HeldStay[]) => xs.map((x) => x.id);
  // The date they wrote beats arithmetic, when the money agrees with it.
  const dates = datesInNote(note);
  const named = stays.filter((s) => dates.includes(s.start.slice(5)));
  if (named.length > 0) {
    const owed = sum(named);
    return { stayIds: ids(named), fit: money === owed ? "exact" : money < owed ? "short" : "over" };
  }
  const total = sum(stays);
  if (money === total) return { stayIds: ids(stays), fit: "exact" };
  if (money > total) return { stayIds: ids(stays), fit: "over" };
  // Some of the stays: only if there is exactly one way to make the amount.
  const few = stays.slice(0, 12);
  const ways: HeldStay[][] = [];
  for (let mask = 1; mask < 1 << few.length && ways.length < 2; mask++) {
    const set = few.filter((_, i) => mask & (1 << i));
    if (sum(set) === money) ways.push(set);
  }
  if (ways.length === 1) return { stayIds: ids(ways[0]), fit: "exact" };
  if (ways.length > 1) return { stayIds: [], fit: "choose" };
  if (stays.every((s) => money < cents(s.owed))) return { stayIds: [stays[0].id], fit: "short" };
  return { stayIds: [], fit: "choose" };
};

/** The one guest this is most plainly from, or null when nobody or several fit. */
export const suggestFor = (p: PaymentToMatch, guests: HeldGuest[], remembered: Map<string, string>): Suggestion | null => {
  const withStays = guests.filter((g) => g.stays.length > 0);
  const as = (g: HeldGuest, why: Suggestion["why"]): Suggestion => ({
    guestId: g.id,
    why,
    ...pickStays(g.stays, cents(p.amount) + cents(g.partPaid), p.note),
  });
  const known = p.payer ? remembered.get(payerKey(p.payer)) : undefined;
  if (known) {
    const g = withStays.find((x) => x.id === known);
    // Somebody TiMag knows with nothing on hold: do not offer it to a stranger.
    return g ? as(g, "remembered") : null;
  }
  // Two people the name could be: only the total can tell them apart, and that
  // is a guess the host looks at (confirmsItself never takes "partly").
  const byTotal = (gs: HeldGuest[]): Suggestion | null => {
    const even = gs.map((g) => as(g, "partly")).filter((s) => s.fit === "exact");
    return even.length === 1 ? even[0] : null;
  };
  const full = withStays.filter((g) => personFit(g, p.payer) === 3);
  if (full.length === 1) return as(full[0], "name");
  if (full.length > 1) return byTotal(full);
  const one = withStays.filter((g) => personFit(g, p.payer) > 0);
  if (one.length === 1) return as(one[0], personFit(one[0], p.payer) === 2 ? "first-name" : "partly");
  if (one.length > 1) return byTotal(one);

  // "Rostam Dinyari" at the bank found nobody (host, 2026-12-24: "not smart
  // enough to recognize this is Rostam"). A guest is often on file under a
  // first name and a word of the host's own. Two last names that differ may
  // still be two people, so without the total to back it the guest is picked
  // but no stay is ticked.
  const alike = withStays.filter((g) => sameFirstName(g, p.payer));
  const alikeEven = alike.map((g) => as(g, "partly")).filter((s) => s.fit === "exact");
  if (alikeEven.length === 1) return alikeEven[0];
  if (alikeEven.length > 1) return null;
  const byAmount = withStays.map((g) => as(g, "amount")).filter((s) => s.fit === "exact");
  if (byAmount.length === 1) return byAmount[0];
  if (byAmount.length === 0 && alike.length === 1) return { guestId: alike[0].id, why: "partly", stayIds: [], fit: "choose" };
  return null;
};

/**
 * The payer's stays that are not on hold. Requests first; a paid stay only
 * when there is no request, since every returning guest has paid ones.
 */
const elsewhere = (p: PaymentToMatch, known: KnownStay[], remembered: Map<string, string>): KnownStay[] => {
  const who = p.payer ? remembered.get(payerKey(p.payer)) : undefined;
  const sure = known.filter((k) => (!!who && k.guestId === who) || personFit(k, p.payer) > 0);
  const theirs = sure.length > 0 || who ? sure : known.filter((k) => sameFirstName(k, p.payer));
  const requests = theirs.filter((k) => k.kind === "request");
  return (requests.length > 0 ? requests : theirs).sort((a, z) => a.start.localeCompare(z.start)).slice(0, 4);
};

/** Who a payment is from, and what else of theirs it may be for. */
export const readPayment = (
  p: PaymentToMatch,
  guests: HeldGuest[],
  remembered: Map<string, string>,
  known: KnownStay[],
): { suggestion: Suggestion | null; known: KnownStay[] } => {
  const s = suggestFor(p, guests, remembered);
  if (s && s.fit === "exact" && (s.why === "remembered" || s.why === "name" || s.why === "first-name")) return { suggestion: s, known: [] };
  const theirs = elsewhere(p, known, remembered);
  // A payer TiMag can name is not a stranger who happens to owe the same.
  return { suggestion: s?.why === "amount" && theirs.length > 0 ? null : s, known: theirs };
};

/** A few dollars off is a rounding or a fee, not another stay. */
export const AUTO_TOLERANCE = 10;

/**
 * True when the host would only have tapped "confirm" anyway: the guest is
 * known by NAME (or a payer TiMag was told before), not by part of a name or
 * the amount alone,
 * and what they paid comes within AUTO_TOLERANCE of what those stays owe. A
 * few dollars short still confirms; the guest's text then says what is left.
 */
export const confirmsItself = (p: PaymentToMatch, s: Suggestion | null, guests: HeldGuest[]): boolean => {
  if (!s || s.why === "amount" || s.why === "partly" || s.stayIds.length === 0) return false;
  const g = guests.find((x) => x.id === s.guestId);
  if (!g) return false;
  const owed = sum(g.stays.filter((x) => s.stayIds.includes(x.id)));
  return Math.abs(cents(p.amount) + cents(g.partPaid) - owed) <= cents(AUTO_TOLERANCE);
};
