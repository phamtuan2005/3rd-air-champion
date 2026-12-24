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
export interface Suggestion {
  guestId: string;
  /** Why this guest: told before, the name fits, only the first name, only the amount. */
  why: "remembered" | "name" | "first-name" | "amount";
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
  const full = withStays.filter((g) => nameFit(g.name, p.payer) === 2);
  if (full.length === 1) return as(full[0], "name");
  if (full.length > 1) return null;
  const first = withStays.filter((g) => nameFit(g.name, p.payer) === 1);
  if (first.length === 1) return as(first[0], "first-name");
  if (first.length > 1) return null;
  const byAmount = withStays.map((g) => as(g, "amount")).filter((s) => s.fit === "exact");
  return byAmount.length === 1 ? byAmount[0] : null;
};

/** A few dollars off is a rounding or a fee, not another stay. */
export const AUTO_TOLERANCE = 10;

/**
 * True when the host would only have tapped "confirm" anyway: the guest is
 * known by NAME (or a payer TiMag was told before), not by the amount alone,
 * and what they paid comes within AUTO_TOLERANCE of what those stays owe. A
 * few dollars short still confirms; the guest's text then says what is left.
 */
export const confirmsItself = (p: PaymentToMatch, s: Suggestion | null, guests: HeldGuest[]): boolean => {
  if (!s || s.why === "amount" || s.stayIds.length === 0) return false;
  const g = guests.find((x) => x.id === s.guestId);
  if (!g) return false;
  const owed = sum(g.stays.filter((x) => s.stayIds.includes(x.id)));
  return Math.abs(cents(p.amount) + cents(g.partPaid) - owed) <= cents(AUTO_TOLERANCE);
};
