import crypto from "crypto";

// Reads the text a bank or Venmo sends when money arrives. The real ones:
//
//   BofA: Jane Roe sent you $75.00. STOP to end account texts
//   BofA: John Doe sent you $35.00 for "JAN 10 TT HOUSE". STOP to end account texts
//
// Venmo words it "paid you". The phone only passes on texts that look like
// these; this checks again, because a key could be used by something else and
// a login code must never be stored.

export interface PaymentText {
  payer: string; // "" when the wording is new but money plainly arrived
  amount: number;
  note: string;
}

const MONEY = String.raw`\$\s?(\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\d+(?:\.\d{2})?)`;
const toAmount = (s: string) => Math.round(Number(s.replace(/,/g, "")) * 100) / 100;
const quoted = (s: string) => /\bfor\s+["“](.*?)["”](?=\W|$)/i.exec(s)?.[1]?.trim() ?? "";
// "BofA: " and "Venmo: " are who is texting, not part of the payer's name.
const dropSender = (s: string) => s.replace(/^[A-Za-z][\w .&-]{1,24}:\s*/, "");

export const parsePaymentText = (raw: string): PaymentText | null => {
  const text = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (!text || /\b(?:pass ?code|verification|security code|one[- ]time|log ?in code)\b/i.test(text)) return null;
  const body = dropSender(text);
  // Money going OUT, or only asked for, is not a payment received.
  if (/^you\s+(?:sent|paid)\b/i.test(body)) return null;
  if (/\b(?:requested|requests|declined|cancell?ed|failed|reversed)\b/i.test(body.replace(/["“].*["”]/, ""))) return null;

  const sent = new RegExp(String.raw`^(.{1,80}?)\s+(?:sent|paid)\s+you\s+${MONEY}`, "i").exec(body);
  if (sent) return ok(sent[1], sent[2], body);
  const from = new RegExp(String.raw`\breceived\s+${MONEY}\s+from\s+([^.,"“]{1,80}?)(?=\s+for\b|[.,"“]|$)`, "i").exec(body);
  if (from) return ok(from[2], from[1], body);
  // A new wording: keep it for the host to read rather than lose a payment.
  const money = new RegExp(MONEY).exec(body);
  if (money && /\b(?:received|deposited|sent you|paid you)\b/i.test(body)) return ok("", money[1], body);
  return null;
};

const ok = (payer: string, amount: string, body: string): PaymentText | null => {
  const value = toAmount(amount);
  return value > 0 ? { payer: payer.trim(), amount: value, note: quoted(body) } : null;
};

/**
 * One text, one payment. The phone sends the moment the text arrived with it,
 * and sends the same moment again when it retries; so a retry is dropped, and
 * a guest who pays the same amount twice in one day counts twice.
 */
export const paymentDedupeKey = (text: string, receivedAt: string) =>
  crypto.createHash("sha256").update(`${text.replace(/\s+/g, " ").trim()}|${receivedAt.trim()}`).digest("hex");
