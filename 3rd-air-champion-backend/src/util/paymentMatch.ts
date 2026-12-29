// Whose payment is this, and what does it pay for?
//
// It started as only ever a SUGGESTION the host tapped to confirm: marking a
// stay paid switches on its door-code reminder (util/reminderPhone leaves held
// stays out). Host, 2026-12-24, after the first days of right matches: "the
// money goes into my pocket", and what matters is the name and the total. So
// when the NAME fits and the TOTAL comes within AUTO_TOLERANCE, it confirms
// itself (whyWaits), a request's as much as a held stay's. The door code still goes only to the phone on the
// booking, never to whoever paid. Anything not plain is said to be not plain,
// never guessed, and waits for the tap.

export interface HeldStay {
  id: string; // the booking row on the stay's first night
  room: string;
  start: string; // yyyy-MM-dd
  nights: number;
  owed: number;
  /** Guest credit already taken off `owed`, so TiBook can show the guest why it is less. */
  credit?: number;
  /** Already marked paid. Never matched on its own, only through its request (AskedFor). */
  paid?: boolean;
  /** The day the guest said they would pay by (expectedPayDate), yyyy-MM-dd, or "". */
  payBy?: string;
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
/**
 * What a guest asked for in one go, as TiMag's Requests shows it: one name, one
 * total, however many stays. Host, 2026-12-24: "You just go to request and
 * check name, total amount".
 */
export interface AskedFor {
  /** "" for a request from a phone that is not on the guest list. */
  guestId: string;
  name: string;
  alias?: string;
  /** The name typed on the request, which may be fuller than the one on file. */
  asked?: string;
  phone: string;
  partPaid: number;
  /** Money of theirs was confirmed after they asked, so a paid stay here is really paid. */
  settled: boolean;
  /** open: not answered yet, so on no calendar. */
  stays: (HeldStay & { open?: boolean })[];
}
export interface Suggestion {
  guestId: string;
  /** Why this guest: told before, the name fits, their request's name and total, only the first name, part of the name, only the amount. */
  why: "remembered" | "name" | "request" | "first-name" | "partly" | "amount";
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
type Named = { name: string; alias?: string; asked?: string };
const namesOf = (g: Named) => [g.name, g.alias ?? "", g.asked ?? ""];
const personFit = (g: Named, payer: string): 0 | 1 | 2 | 3 => {
  let best: 0 | 1 | 2 | 3 = 0;
  for (const name of namesOf(g)) {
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
const sameFirstName = (g: Named, payer: string): boolean => {
  const first = words(payer)[0] ?? "";
  return first.length > 1 && namesOf(g).some((n) => words(n)[0] === first);
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// More days of the month just named: "Feb. 22 & 23", "March 8, 9, 10". Not a
// count ("Jan 4, 2 nights"), a year, a time, nor the end of a range.
const MORE_DAYS = /^\s*(?:,|&|\+|and\b)\s*(?:and\s+)?(\d{1,2})(?:st|nd|rd|th)?(?![\d/:]|\.\d|\s*(?:nights?|guests?|people|persons?|ppl|pax|rooms?|beds?|am|pm|x)\b)/i;
/** "MM-dd" of each date a payer wrote in the note ("JAN 10 TT HOUSE", "1/10", "Feb. 22 & 23"). */
export const datesInNote = (note: string): string[] => {
  const out: string[] = [];
  const add = (m: number, d: number) => {
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) out.push(`${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  };
  for (const m of note.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*(\d{1,2})(?:st|nd|rd|th)?\b/gi)) {
    const month = MONTHS.indexOf(m[1].toLowerCase()) + 1;
    add(month, Number(m[2]));
    let rest = note.slice(m.index! + m[0].length);
    for (let more = MORE_DAYS.exec(rest); more; more = MORE_DAYS.exec(rest)) {
      add(month, Number(more[1]));
      rest = rest.slice(more[0].length);
    }
  }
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
    // Not every night written down, but the money is for all they have on hold.
    if (money !== owed && money === sum(stays)) return { stayIds: ids(stays), fit: "exact" };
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
  const withStays = guests.map((g) => ({ ...g, stays: g.stays.filter((s) => !s.paid) })).filter((g) => g.stays.length > 0);
  const as = (g: HeldGuest, why: Suggestion["why"]): Suggestion => ({
    guestId: g.id,
    why,
    ...pickStays(g.stays, cents(p.amount) + cents(g.partPaid), p.note),
  });
  const known = p.payer ? remembered.get(payerKey(p.payer)) : undefined;
  if (known) {
    const g = withStays.find((x) => x.id === known);
    if (g) return as(g, "remembered");
    // Somebody TiMag knows with nothing on hold: do not offer it to a stranger.
    // A guest of the same name is no stranger (one person, on file twice), but
    // the host looks first.
    const same = withStays.filter((x) => personFit(x, p.payer) > 0);
    return same.length === 1 ? as(same[0], "partly") : null;
  }
  // Two people the name could be: only the total can tell them apart.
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

/** Can be confirmed from a payment: every stay is on the calendar, and none has had its money. */
export const payable = (r: AskedFor) => r.stays.length > 0 && r.stays.every((s) => !s.open && !(s.paid && r.settled));

/** The requests of this payer, the best fitting name only. */
const askedBy = (p: PaymentToMatch, asked: AskedFor[], remembered: Map<string, string>): AskedFor[] => {
  const who = p.payer ? remembered.get(payerKey(p.payer)) : undefined;
  const fits = asked.map((r) => ({ r, fit: who && r.guestId === who ? 4 : personFit(r, p.payer) || (sameFirstName(r, p.payer) ? 0.5 : 0) }));
  const best = Math.max(0, ...fits.map((x) => x.fit));
  return best > 0 ? fits.filter((x) => x.fit === best).map((x) => x.r) : [];
};

/** Who a payment is from, and what else of theirs it may be for. */
export const readPayment = (
  p: PaymentToMatch,
  guests: HeldGuest[],
  remembered: Map<string, string>,
  asked: AskedFor[],
  paid: KnownStay[],
): { suggestion: Suggestion | null; known: KnownStay[] } => {
  const s = suggestFor(p, guests, remembered);
  if (s && s.fit === "exact" && (s.why === "remembered" || s.why === "name" || s.why === "first-name")) return { suggestion: s, known: [] };

  // The name and the total of one request: all of its stays, whether they are
  // on hold or were accepted without a hold.
  const evenTo = (r: AskedFor) => sum(r.stays) === cents(p.amount) + cents(r.partPaid);
  const theirs = askedBy(p, asked, remembered);
  const even = askedBy(p, asked.filter(evenTo), remembered);
  if (even.length === 1 && payable(even[0]))
    return { suggestion: { guestId: even[0].guestId, why: "request", stayIds: even[0].stays.map((x) => x.id), fit: "exact" }, known: [] };

  // Only to be named. The request with the right total alone, if there is one;
  // a stay already marked paid only when no request is open, since every
  // returning guest has those.
  const open = (even.length > 0 ? even : theirs).flatMap((r) =>
    r.stays
      .filter((x) => x.open)
      .map((x): KnownStay => ({ kind: "request", guestId: r.guestId, name: r.name, room: x.room, start: x.start, nights: x.nights, total: x.owed })),
  );
  const who = p.payer ? remembered.get(payerKey(p.payer)) : undefined;
  const sure = paid.filter((k) => (!!who && k.guestId === who) || personFit(k, p.payer) > 0);
  const paidTheirs = sure.length > 0 || who ? sure : paid.filter((k) => sameFirstName(k, p.payer));
  const known = (open.length > 0 ? open : paidTheirs).sort((a, z) => a.start.localeCompare(z.start)).slice(0, 12);
  // A payer TiMag can name is not a stranger who happens to owe the same.
  return { suggestion: s?.why === "amount" && known.length > 0 ? null : s, known };
};

/** A few dollars off is a rounding or a fee, not another stay. */
export const AUTO_TOLERANCE = 10;

/** Money the host marked received by hand, on a request in the To Do. */
export interface HandMarked {
  guestId: string;
  name: string;
  alias?: string;
  amount: number;
}
/**
 * The bank's text can come after the host's own tap. It is the same money, so
 * it must not confirm this guest's NEXT stay as well: a guest who asks for the
 * same Mondays every month owes the same total each time.
 */
export const markedFor = (p: { payer: string; amount: number }, marked: HandMarked[], remembered: Map<string, string>): HandMarked | null =>
  marked.find(
    (m) =>
      Math.abs(cents(m.amount) - cents(p.amount)) <= AUTO_TOLERANCE * 100 &&
      (remembered.get(payerKey(p.payer)) === m.guestId || personFit(m, p.payer) > 0),
  ) ?? null;

// ── confirming by itself ────────────────────────────────────────────────────
//
// The host's rule, 2026-12-27, after being asked to tap for Sean Yoo's $300,
// his full name and his exact total: "I am not sure why you keep asking me to
// confirm such a trivial thing", "just auto confirm". So the bank's payment
// waits ONLY when TiMag cannot tell who paid or what for. Do not add a reason
// to wait without asking the host.

/**
 * Why a payment waits for the tap:
 *  who    nobody plainly fits the name
 *  two    more than one guest does, and the total does not settle it
 *  stays  the guest is clear, but not which of their stays
 *  total  it is not what they owe
 *  over   stays that are over and were never on hold: likely paid at the time
 */
export type Wait = "who" | "two" | "stays" | "total" | "over";

type Person = HeldGuest | AskedFor;
/** One key per person; a request from a phone that is not on the guest list has no guest yet. */
const personKey = (x: Person) => ("guestId" in x ? x.guestId || `phone ${x.phone}` : x.id);
const inFull = (x: Person, p: PaymentToMatch): boolean => {
  const money = cents(p.amount) + cents(x.partPaid);
  if ("guestId" in x) return sum(x.stays) === money && !x.stays.some((y) => y.paid && x.settled);
  const held = x.stays.filter((y) => !y.paid);
  return held.length > 0 && pickStays(held, money, p.note).fit === "exact";
};

/**
 * Is it plainly from this person? A full name, a first name, or a name and an
 * initial, when nobody fits the name better. Where others fit as well, a second
 * Rostam, the total to the cent settles it, as it would for the host.
 */
const nameWaits = (p: PaymentToMatch, key: string, exact: boolean, people: Person[], remembered: Map<string, string>): Wait | null => {
  const who = p.payer ? remembered.get(payerKey(p.payer)) : undefined;
  if (who === key) return null;
  const fitOf = (x: Person) => personFit(x, p.payer);
  const fit = Math.max(0, ...people.filter((x) => personKey(x) === key).map(fitOf));
  // Remembered for somebody else: only the full name says it is not them this
  // time (or that one person is on file twice).
  if (fit < (who ? 3 : 1) || (fit === 1 && !exact)) return "who";
  const others = people.filter((x) => personKey(x) !== key && fitOf(x) > 0);
  if (others.some((x) => fitOf(x) > fit)) return "two";
  // The same first AND last name owing the same is one person on file twice.
  if (fit === 3) return exact || !others.some((x) => fitOf(x) === 3) ? null : "two";
  return others.some((x) => !exact || inFull(x, p)) ? "two" : null;
};

/** null: it confirms itself. `today` is the house's, yyyy-MM-dd. */
export const whyWaits = (
  p: PaymentToMatch,
  s: Suggestion | null,
  guests: HeldGuest[],
  remembered: Map<string, string>,
  asked: AskedFor[],
  today: string,
): Wait | null => {
  const people: Person[] = [...guests, ...asked];
  if (!s) {
    const fits = new Set(people.filter((x) => personFit(x, p.payer) > 0).map(personKey));
    return fits.size === 0 ? "who" : fits.size === 1 ? "stays" : "two";
  }
  if (s.why === "amount") return "who";
  if (s.stayIds.length === 0) return nameWaits(p, s.guestId, false, people, remembered) ?? "stays";

  if (s.why !== "request") {
    const g = guests.find((x) => x.id === s.guestId);
    if (!g) return "who";
    const off = cents(p.amount) + cents(g.partPaid) - sum(g.stays.filter((x) => s.stayIds.includes(x.id)));
    // A few dollars short still confirms; the guest's text then says what is left.
    return nameWaits(p, s.guestId, off === 0, people, remembered) ?? (Math.abs(off) <= cents(AUTO_TOLERANCE) ? null : "total");
  }

  // A request's own total, to the cent (readPayment).
  const r = asked.find((x) => x.guestId === s.guestId && x.stays.length === s.stayIds.length && x.stays.every((y) => s.stayIds.includes(y.id)));
  if (!r || !s.guestId || !payable(r)) return "stays";
  const name = nameWaits(p, s.guestId, true, people, remembered);
  if (name) return name;
  // Other stays of theirs on hold that come to the same money, or that the
  // payer's note names by date.
  const outside = (guests.find((g) => g.id === s.guestId)?.stays ?? []).filter((x) => !x.paid && !s.stayIds.includes(x.id));
  const money = cents(p.amount) + cents(r.partPaid);
  const dates = datesInNote(p.note);
  if (outside.length > 0 && (sum(outside) === money || outside.some((x) => cents(x.owed) === money || dates.includes(x.start.slice(5))))) return "stays";
  const over = (x: HeldStay) => new Date(Date.parse(`${x.start}T00:00:00Z`) + x.nights * 86_400_000).toISOString().slice(0, 10) < today;
  return r.stays.some((x) => !x.paid || !over(x)) ? null : "over";
};

/**
 * The one request nobody has answered yet that this money plainly pays for, or
 * null. `asked` holds those with the total booking them would charge
 * (util/openRequests loadAnswers).
 */
export const answerFor = <T extends AskedFor>(p: PaymentToMatch, asked: (AskedFor | T)[], answers: T[], guests: HeldGuest[], remembered: Map<string, string>): T | null => {
  const even = askedBy(p, asked.filter((r) => inFull(r, p)), remembered);
  const one = even.length === 1 ? answers.find((a) => a === even[0]) : undefined;
  return one && !nameWaits(p, personKey(one), true, [...guests, ...asked], remembered) ? one : null;
};
