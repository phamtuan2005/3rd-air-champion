// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/payWays.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { formatPhone } from "./formatPhone";

// How a guest pays the house: Zelle to the host's own number, or Venmo with the
// host's QR code (host, 2026-12-29: "We need to proactive give the guest the
// info about the payment method").
//
// The confirmation used to end at "To pay = $160" and leave the guest to ask
// how. Every booking then cost the host one more text, and the guest a wait.
// The confirmation text (util/confirmationText) and TiBook's Pay button
// (components/tibook/PayPopup) both read this, so they name the same number and
// the same Venmo. It is copied to the backend with confirmationText by
// scripts/sync-cleaning-rule.js, for the texts the server writes.

export interface PayWays {
  /** The host's number, as saved in TiMag. "" = Zelle is not offered. */
  zellePhone?: string;
  /** Who the guest should see their bank name before they send. */
  zelleName?: string;
  /** Without the "@". "" = not set. */
  venmoUsername?: string;
  /** Where the host's own Venmo QR picture is. "" = none uploaded. */
  venmoQr?: string;
}

export const takesVenmo = (w: PayWays) => !!(w.venmoUsername || w.venmoQr);
export const canPay = (w: PayWays | null | undefined): w is PayWays => !!w && (!!w.zellePhone || takesVenmo(w));

/** TiBook, opened on the Pay screen. */
export const payPageUrl = (origin: string) => `${origin.replace(/\/+$/, "")}/book?pay`;

/**
 * A Venmo name however the host pastes it: "@Name", "Name", or the profile
 * link. "" for anything else. The guest's money goes to whatever this returns,
 * so it is never repaired or guessed at.
 */
export const cleanVenmoUsername = (typed: string): string => {
  const text = (typed ?? "").trim();
  const link = text.match(/^(?:https?:\/\/)?(?:www\.|account\.)?venmo\.com\/(?:u\/)?([^/?#]+)\/?(?:[?#].*)?$/i);
  const name = (link ? link[1] : text).replace(/^@/, "");
  // "venmo.com/code?user_id=…" is what a QR code holds: a code, not a name.
  if (link && name.toLowerCase() === "code") return "";
  return /^[A-Za-z0-9_-]{2,30}$/.test(name) ? name : "";
};

/**
 * The note that goes with the payment. TiMag matches a payment by the payer's
 * name and the total, and a check-in date in the note settles which stay when
 * both could be two (backend util/paymentMatch, datesInNote). English and
 * "Jan 10" always, because that is what it reads. More than four dates is a
 * regular paying for a run of stays: the total says so by itself, and a note
 * that long gets cut.
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const payNote = (checkIns: string[]): string => {
  const days = [...new Set(checkIns.map((d) => d.slice(0, 10)))].sort();
  if (days.length === 0 || days.length > 4) return "TT House";
  return `TT House ${days.map((d) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`).join(", ")}`;
};

/**
 * Opens Venmo on the host with the amount and note filled in; the guest still
 * presses Pay there. encodeURIComponent and not URLSearchParams, which writes a
 * space as "+", and that "+" would show in the note.
 */
export const venmoPayUrl = (username: string, amount: number | null, note: string): string =>
  `https://venmo.com/${encodeURIComponent(username)}?txn=pay${amount ? `&amount=${amount.toFixed(2)}` : ""}&note=${encodeURIComponent(note)}`;

/**
 * The lines under "To pay" in a text. A text cannot carry the QR code, so it
 * carries the link to the screen that shows it. Only what the host has set up:
 * a guest is never sent looking for a Venmo code that is not there.
 */
export const payLines = (w: PayWays, payUrl: string): string => {
  const lines: string[] = [];
  if (w.zellePhone) lines.push(`* Zelle to ${formatPhone(w.zellePhone)}${w.zelleName ? ` (${w.zelleName})` : ""}`);
  if (takesVenmo(w)) {
    const who = w.venmoUsername ? ` to @${w.venmoUsername}` : "";
    lines.push(`* Venmo${who}, ${w.venmoQr ? "QR code here" : "pay here"}: ${payUrl}`);
  }
  if (lines.length === 0) return "";
  return [lines.length > 1 ? "Two ways to pay:" : "How to pay:", ...lines].join("\n");
};
