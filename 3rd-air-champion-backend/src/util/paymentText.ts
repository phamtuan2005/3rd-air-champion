import crypto from "crypto";

// Reads the text a bank or Venmo sends when money arrives. The real ones:
//
//   BofA: Jane Roe sent you $75.00. STOP to end account texts
//   BofA: John Doe sent you $35.00 for "JAN 10 TT HOUSE". STOP to end account texts
//
// Venmo's have no "Venmo" in them, and the payer's own note stands bare at the
// end, over as many lines as they typed (the host's screenshot, 2026-12-27):
//
//   Sean Yoo paid you $300.00 Room
//   Susan Wu paid you $438.00 Queen
//   Jan. 11
//   Feb. 22 & 23
//
// The phone only passes on texts that look like these; this checks again, because a key could be used by something else and
// a login code must never be stored.
//
// Since 2026-12-24 also the bank APP's notifications (host: "Yes, both"), from
// the same macro. Nobody has seen their exact words yet, so the reading below
// is lenient about the wording and strict about the direction: money that
// arrived, never money that left, was asked for, or is only a balance.

export interface PaymentText {
  payer: string; // "" when the wording is new but money plainly arrived
  amount: number;
  note: string;
  /**
   * A direct deposit: AirBnB paying the host, never a guest (guests pay by
   * Zelle or Venmo). Shown, but never offered for a guest's stay.
   */
  kind?: "deposit";
}

/** What the phone passed on: the bank's text message, or its app's notification. */
export type HeardFrom = "text" | "app";
export interface PhoneMessage {
  from: HeardFrom;
  /**
   * The bank's own words: its app, or a text that begins "BofA" (host,
   * 2026-12-24: "BofA from the beginning"). Only these confirm a stay by
   * themselves (route/reminderPhoneRoute), and only these are paired, a text
   * with the app alert of the same payment (util/payments recordPayment).
   *
   * The host's own decision, not an oversight: anyone can begin a text "BofA",
   * a guest who knows their own name and total included. Told so, and asked
   * whether such a text should wait for the tap, the host chose "Confirm by
   * themselves" (2026-12-24). Do not tighten it without asking them again.
   */
  fromBank: boolean;
  /**
   * A text in Venmo's exact wording. Confirms by itself as the bank's does: the
   * host's choice, 2026-12-27, asked to tap for a Venmo payment ("just auto
   * confirm", "Wait Venmo still wait for the tap?"). Do not put the tap back
   * without asking the host.
   *
   * When the macro passes on who sent it ("@@from", below), only Venmo's own
   * number will do. A macro without that line gives only the wording, which
   * anyone who knows a guest's name and total can write; it counts all the
   * same, so that no guest waits for the host to change the macro.
   */
  fromVenmo: boolean;
  /** Venmo's wording from another number: likely faked, and the host is told so. */
  notVenmos?: boolean;
  /** null: not money received. Nothing of it may be stored. */
  payment: PaymentText | null;
  /** The words worth keeping: no balance, no account number. */
  text: string;
}

const MONEY = String.raw`\$\s?(\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d+(?:\.\d{2})?)`;
const toAmount = (s: string) => Math.round(Number(s.replace(/,/g, "")) * 100) / 100;
const quoted = (s: string) => /\bfor\s+["“](.*?)["”](?=\W|$)/i.exec(s)?.[1]?.trim() ?? "";
// "BofA: " and "Venmo: " are who is texting, not part of the payer's name.
const dropSender = (s: string) => {
  const from = s.replace(/^\W+(?=BofA\b)/i, "");
  const words = from.replace(/^[A-Za-z][\w .&®™-]{1,24}:\s*/, "");
  return words === from ? from.replace(/^BofA\s+/i, "") : words;
};
/** Begins with "BofA", whatever follows it ("BofA:", "BofA Alert:"): the host's own test, "Beginning of the text". */
const BANK_TEXT = /^\W*BofA\b/i;
// The payer's own words, which must never decide what kind of message it is.
const unquoted = (s: string) => s.replace(/["“].*["”]/, "");
// Who it is from, up to the next word that is not a name.
const FROM = String.raw`\bfrom:?\s+([^.,"“($]{1,80}?)(?=\s+(?:for|on|via|with|through|by|to|into|in|of|was|is|has|posted|credited)\b|[.,"“($]|$)`;
const cleanName = (s: string) => s.replace(/^\W+|[\s.,:;-]+$/g, "").replace(/\s+(?:has|just)$/i, "");
const isOwnAccount = (name: string) => /^(?:you|your|the|a|an|acct|account|checking|savings)\b/i.test(name);

/** A balance is the host's own business: TiMag neither reads it as money received nor keeps it. */
const withoutBalance = (s: string) =>
  s
    .replace(new RegExp(String.raw`(?:\b(?:your|new|current|available|ending|account)\s+)*\bbalance\b[^$"“”]{0,60}${MONEY}`, "gi"), "")
    .replace(new RegExp(String.raw`${MONEY}\s+(?:is\s+)?(?:your\s+)?(?:(?:new|current|available|ending|account)\s+)*balance\b`, "gi"), "");
const keepable = (s: string) =>
  withoutBalance(s)
    .replace(/\b((?:account|acct|checking|savings|ending(?: in)?)\W{0,3})(?:[x*•.…-]*\d{3,})\b/gi, "$1…")
    .replace(/\s+/g, " ")
    .trim();

const isCode = (s: string) => /\b(?:pass ?code|verification|security code|one[- ]time|log ?in code)\b/i.test(s);
const SENT_YOU = new RegExp(String.raw`\b(?:sent|paid)\s+you\s+${MONEY}`, "i");

// "<name> paid you $<amount with cents>", then the payer's own note, or nothing.
// Nothing stands before the name, so "PayPal: Jane Roe paid you" is not it.
const VENMO = new RegExp(String.raw`^([\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’&()-]{0,79}?) paid you (\$\d{1,3}(?:,?\d{3})*\.\d{2})(?: (.*))?$`, "u");
const OTHER_APP = /^(?:bofa|bank of america|zelle|pay ?pal|cash ?app|apple|google|chime|wise|revolut)\b/i;
/**
 * Only the words before the note say who paid and how much. The note is the
 * guest's: "sorry I cancelled", "$500" or "what is the passcode" in it is not
 * the message being cancelled, another amount, or a code.
 */
const readVenmo = (raw: string): { payment: PaymentText; text: string } | null => {
  const m = VENMO.exec(String(raw ?? "").replace(/\s+/g, " ").trim());
  if (!m || OTHER_APP.test(m[1]) || /^you$/i.test(m[1])) return null;
  const amount = toAmount(m[2].slice(1));
  if (!(amount > 0)) return null;
  // A code is never stored, wherever it stands.
  const note = isCode(m[3] ?? "") ? "" : (m[3] ?? "").trim().slice(0, 280);
  return { payment: { payer: cleanName(m[1]), amount, note }, text: `${m[1]} paid you ${m[2]}${note ? ` ${note}` : ""}` };
};
/** Venmo's payment texts come from this short code (the host's screenshot, 2026-12-27; Venmo's help pages say the same of its texts). */
export const VENMO_NUMBER = "86753";
export const isVenmoText = (raw: string) => !!readVenmo(raw);

export const parsePaymentText = (raw: string): PaymentText | null => {
  const venmo = readVenmo(raw);
  if (venmo) return venmo.payment;
  const text = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!text || isCode(text)) return null;
  const body = dropSender(text);
  // Money going OUT, or only asked for, is not a payment received.
  if (/^you\s+(?:sent|paid)\b/i.test(body)) return null;
  if (/\b(?:requested|requests|declined|cancell?ed|failed|reversed)\b/i.test(unquoted(body))) return null;

  const sent = new RegExp(String.raw`^(.{1,80}?)\s+(?:sent|paid)\s+you\s+${MONEY}`, "i").exec(body);
  if (sent) return ok(sent[1], sent[2], body);
  const plain = withoutBalance(unquoted(body));
  if (/\bdirect deposit/i.test(plain)) return readDeposit(plain);
  // The bank thanking the host for a card payment, a shop giving money back, or
  // somebody else receiving what the host sent.
  if (/\b(?:we(?:['’]ve| have)? received|received (?:your|by)|credit card|refund(?:ed)?)\b/i.test(plain)) return null;
  const name = new RegExp(FROM, "i").exec(plain)?.[1] ?? "";
  if (name && isOwnAccount(name)) return null;
  const from = new RegExp(String.raw`\breceived\s+${MONEY}\s+${FROM}`, "i").exec(plain);
  if (from) return ok(from[2], from[1], body);
  const money = new RegExp(MONEY).exec(plain);
  // "Zelle payment received. $75.00 from Jane Roe", in whatever order.
  if (money && name && /\bzelle\b/i.test(plain)) return ok(name, money[1], body);
  // A new wording: keep it for the host to read rather than lose a payment.
  if (money && /\b(?:received|deposited|sent you|paid you)\b/i.test(plain)) return ok("", money[1], body);
  return null;
};

export const AIRBNB_PAYOUT = "Airbnb payout";
export const DIRECT_DEPOSIT = "Direct deposit";

const ok = (payer: string, amount: string, body: string): PaymentText | null => {
  const value = toAmount(amount);
  if (!(value > 0)) return null;
  // AirBnB's money covers its own stays, which no guest owes for.
  if (/\bair\s?bnb\b/i.test(payer)) return { payer: AIRBNB_PAYOUT, amount: value, note: "", kind: "deposit" };
  return { payer: cleanName(payer), amount: value, note: quoted(body) };
};

/**
 * "Direct deposit of $1,234.56 from AIRBNB PAYMENTS". Kept when it is AirBnB's,
 * or when the bank does not say whose it is. One that names anybody else, such
 * as an employer, is none of TiMag's business and is not stored at all: a
 * co-host's phone may hear these alerts too.
 */
const readDeposit = (s: string): PaymentText | null => {
  // An advert for direct deposit, or one that has not arrived yet: the bank
  // says so again when it has, and it would count twice.
  if (/\b(?:set ?up|switch|enroll|bonus|offer|earn|qualif\w+|up to|pending|scheduled|expected|will be)\b|\bget \$/i.test(s)) return null;
  const money = new RegExp(MONEY).exec(s);
  const amount = money ? toAmount(money[1]) : 0;
  if (!(amount > 0)) return null;
  const deposit = (payer: string): PaymentText => ({ payer, amount, note: "", kind: "deposit" });
  if (/air\s?bnb/i.test(s)) return deposit(AIRBNB_PAYOUT);
  if (new RegExp(FROM, "i").test(s) || /\b(?:payroll|salary|paycheck)\b/i.test(s)) return null;
  return deposit(DIRECT_DEPOSIT);
};

/**
 * What the "Payment received" macro posts. One macro, two kinds of trigger, one
 * body, so the parts that do not apply come empty (or as MacroDroid's own
 * "[sms_message]", unfilled):
 *
 *   BofA: Jane Roe sent you $75.00. STOP to end account texts
 *   @@app
 *   @@title …
 *   @@text …
 *   @@big …
 *   @@from 86753
 *
 * "@@from", who sent the text, is newer than the rest and may be missing. The
 * last one counts: the macro writes it after everything a guest could have
 * typed.
 *
 * The text comes first and bare, so a body from the older macro, which is the
 * text alone, reads the same.
 *
 * "app" matters: the app's alert may confirm a stay by itself, and a text only
 * when it begins "BofA" (PhoneMessage, fromBank). The macro passes texts on
 * whoever sent them, so one must not pass for the app. It is "app" only when the text's place came
 * without a text and the macro's one "@@app" is the only one. Without a text
 * means unfilled ("[sms_message]") OR blank: which of the two MacroDroid sends
 * has not been seen yet, and taking only the first would drop every alert of
 * the bank's app without a word. A text written to look like an app alert
 * fills the text's place, and the macro adds its own "@@app" after it: two, so it is a text.
 */
const UNFILLED = /^\s*[[{]\w+[\]}]\s*$/;
export const readPhoneMessage = (raw: string): PhoneMessage => {
  const filled = (s: string) => (UNFILLED.test(s) ? "" : s.trim());
  const body = String(raw ?? "");
  const cut = body.search(/^@@app\s*$/m);
  const marks = body.match(/^@@app\s*$/gm)?.length ?? 0;
  const isApp = cut >= 0 && marks === 1 && filled(body.slice(0, cut)) === "";
  if (!isApp) {
    // A text: the words before the macro's own "@@app" (the last one).
    const last = body.search(/^@@app\s*$(?![\s\S]*^@@app\s*$)/m);
    const sms = filled(last < 0 ? body : body.slice(0, last));
    const venmo = readVenmo(sms);
    if (venmo) {
      const sender = filled(last < 0 ? "" : ([...body.slice(last).matchAll(/^@@from[ \t]*(.*)$/gm)].pop()?.[1] ?? "")).replace(/\D/g, "");
      const other = sender !== "" && sender !== VENMO_NUMBER;
      return { from: "text", fromBank: false, fromVenmo: !other, ...(other ? { notVenmos: true } : {}), payment: venmo.payment, text: keepable(venmo.text) };
    }
    return { from: "text", fromBank: BANK_TEXT.test(sms), fromVenmo: false, payment: parsePaymentText(sms), text: keepable(sms) };
  }

  const part = (name: string) => filled(new RegExp(String.raw`^@@${name}[ \t]*([\s\S]*?)(?=^@@\w+|(?![\s\S]))`, "m").exec(body.slice(cut))?.[1] ?? "");
  const title = part("title");
  const [text, big] = [part("text"), part("big")];
  const words = big.length > text.length ? big : text;
  const whole = [title, words].filter(Boolean).join(". ");
  // A code anywhere in it, and none of it is read.
  if (!whole || isCode(whole)) return { from: "app", fromBank: true, fromVenmo: false, payment: null, text: "" };
  // "Direct deposit" may be in the title and the money in the words under it.
  const tries = /\bdirect deposit/i.test(unquoted(whole)) && !SENT_YOU.test(words) ? [whole] : [words, title, whole];
  const read = tries.map(parsePaymentText).filter((p): p is PaymentText => !!p);
  const best = read.find((p) => p.payer) ?? read[0] ?? null;
  // The name may be in the title and the payer's note under it.
  const payment = best && !best.kind && !best.note ? { ...best, note: quoted(whole) } : best;
  return { from: "app", fromBank: true, fromVenmo: false, payment, text: keepable(whole) };
};

/**
 * One text, one payment. A phone that sends the moment the text arrived sends
 * the same moment again when it retries; so a retry is dropped, and a guest who
 * pays the same amount twice in one day counts twice. The macro on the host's
 * phone sends no moment: util/payments recordPayment goes by the clock then.
 */
export const paymentDedupeKey = (text: string, receivedAt: string) =>
  crypto.createHash("sha256").update(`${text.replace(/\s+/g, " ").trim()}|${receivedAt.trim()}`).digest("hex");
