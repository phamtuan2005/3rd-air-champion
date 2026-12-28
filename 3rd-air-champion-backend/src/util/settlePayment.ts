import Payment from "../model/paymentSchema";
import { houseToday } from "./houseNights";
import { Answer, loadAnswers, markRequestPaid } from "./openRequests";
import { AskedFor, HandMarked, HeldGuest, KnownStay, PaymentToMatch, Wait, answerFor, markedFor, readPayment, suggestFor, whyWaits } from "./paymentMatch";
import { PaymentError, confirmPayment, loadAsked, loadHandMarked, loadHeldGuests, loadPayers, withAsked } from "./payments";
import { isVenmoText } from "./paymentText";
import { pushToHost } from "./pushAlert";

// The bank's payment, or Venmo's, confirmed with no tap: whenever it is clear who paid and
// what for (paymentMatch, whyWaits), the stays are marked paid and the guest is
// texted. Host, 2026-12-27: "We don't need to wait. And the guest no need to
// wait", and "just auto confirm". What is not clear waits, and its card says
// why, so nobody has to guess again what held a payment back.

type House = { _id: any; calendar?: any; name?: string };

export interface Books {
  guests: HeldGuest[];
  payers: Map<string, string>;
  marked: HandMarked[];
  asked: AskedFor[];
  paid: KnownStay[];
  answers: Answer[];
  today: string;
}
export const loadBooks = async (host: House, now: Date): Promise<Books> => {
  const [guests, payers, marked, { asked, paid }, answers] = await Promise.all([
    loadHeldGuests(host, now),
    loadPayers(host._id),
    loadHandMarked(host._id, now),
    loadAsked(host, now).catch(() => ({ asked: [] as AskedFor[], paid: [] as KnownStay[] })),
    loadAnswers(host, now).catch(() => [] as Answer[]),
  ]);
  return { guests, payers, marked, asked, paid, answers, today: houseToday(now) };
};

export type Pick = { guestId: string; stayIds: string[]; name: string } | { answer: Answer; name: string };

const WORDS: Record<Wait, string> = {
  who: "TiMag is not sure who it is from.",
  two: "More than one guest fits this name.",
  stays: "TiMag can't tell which stays it pays for.",
  total: "The total is not what they owe.",
  over: "Those stays are over and were not on hold, so they may be paid already.",
};
const NOT_TRUSTED = "It did not come from Bank of America or Venmo, so TiMag does not trust it by itself.";
const OLD_VENMO = "It came in before TiMag confirmed Venmo payments by itself.";
const CLEAR_NOW = "It did not match when it came in. It does now.";

/** What the payment pays for when that is clear, or why it is not. */
export const judge = (p: PaymentToMatch, b: Books): { pick: Pick | null; waits: string } => {
  const by = markedFor(p, b.marked, b.payers);
  if (by) return { pick: null, waits: `You already marked ${by.name}'s payment received.` };
  if (!p.payer) return { pick: null, waits: "The bank did not say who paid." };

  // Unanswered requests at the price booking them would charge, not as loadAsked
  // guesses it: credit and deal nights count here.
  const answered = b.asked.map((r) => ({ ...r, stays: r.stays.filter((s) => !s.open) })).filter((r) => r.stays.length > 0);
  const asked: AskedFor[] = [...answered, ...b.answers];
  let why: Wait | null = null;
  // The exact match first, then a stay on hold a few dollars off.
  for (const s of [readPayment(p, b.guests, b.payers, asked, b.paid).suggestion, suggestFor(p, b.guests, b.payers)]) {
    const w = whyWaits(p, s, b.guests, b.payers, asked, b.today);
    if (!w && s) {
      const name = withAsked(b.guests, asked).find((g) => g.id === s.guestId)?.name ?? "";
      return { pick: { guestId: s.guestId, stayIds: s.stayIds, name }, waits: "" };
    }
    why ??= w;
  }
  const answer = answerFor(p, asked, b.answers, b.guests, b.payers);
  if (answer) return { pick: { answer, name: answer.name }, waits: "" };
  return { pick: null, waits: WORDS[why ?? "who"] };
};

/** Heard in words that confirm by themselves. */
export const trusted = (m: { fromBank?: boolean; fromVenmo?: boolean }) => !!(m.fromBank || m.fromVenmo);

/** Why a payment on the host's list is still there, in words for its card. */
export const waitsBecause = (p: any, b: Books): string =>
  trusted(p) ? judge(p, b).waits || p.waits || CLEAR_NOW : p.waits ? p.waits : isVenmoText(p.text) ? OLD_VENMO : NOT_TRUSTED;

/** `elsewhere`: the bank's other message, or the host's tap, is confirming it at this moment. Nothing to tell. */
type Settled = { confirmed: true; name: string; willText: boolean } | { confirmed: false; waits: string; elsewhere?: boolean };

// The bank's text and its app's alert come within a second of each other.
const settling = new Set<string>();

/** Confirms what `judge` picked. Not confirmed: the payment is still on the list, and says why. */
export const settle = async (host: House, paymentId: string, pick: Pick, now: Date): Promise<Settled> => {
  if (settling.has(paymentId)) return { confirmed: false, waits: "", elsewhere: true };
  settling.add(paymentId);
  const pay = () =>
    "answer" in pick
      ? // Nobody had answered: books it first, if every night is still free.
        markRequestPaid(host, { id: pick.answer.request, total: pick.answer.total, paymentId }, now)
      : confirmPayment(host, paymentId, { guestId: pick.guestId, stayIds: pick.stayIds, textGuest: true }, now);
  try {
    // Once more after a failure of the database's own: the payment is claimed
    // again, so a second try cannot confirm or text twice.
    const { willText } = await pay().catch((e) => {
      if (e instanceof PaymentError || "answer" in pick) throw e;
      return pay();
    });
    return { confirmed: true, name: pick.name, willText };
  } catch (error: any) {
    console.error("payment not confirmed:", error?.message ?? error);
    const waits = error instanceof PaymentError ? error.message : "TiMag could not save it. Tap to try again.";
    const still = await Payment.updateOne({ _id: paymentId, status: "new" }, { $set: { waits } });
    return { confirmed: false, waits, elsewhere: still.matchedCount === 0 };
  } finally {
    settling.delete(paymentId);
  }
};

export const confirmedAlert = (o: { name: string; willText: boolean }) => `Confirmed: ${o.name}. ${o.willText ? "The phone texts them now." : "No phone to text."}`;

/** A guest who pays first and is booked after: this long, the payment still finds the stay by itself. */
const WAITING_MS = 24 * 60 * 60 * 1000;

/**
 * Payments that came BEFORE their stay was on the calendar. Looked at when the
 * phone asks for texts, so the guest hears seconds after the booking is made.
 *
 * Only for stays booked after the payment came. The ones that were there then
 * did not match then, and what changed since may be the host settling it
 * another way: with two equal stays on hold, marking one paid on the calendar
 * must not make this confirm the other.
 *
 * Venmo payments from before they confirmed by themselves carry no fromVenmo,
 * so they stay for the host's tap: the host has dealt with those guests by hand
 * ("I already texted the guest", 2026-12-27), and must not text them again.
 */
export const settleWaiting = async (host: House, now: Date): Promise<void> => {
  const waiting: any[] = await Payment.find({
    host: host._id, status: "new", $or: [{ fromBank: true }, { fromVenmo: true }], kind: { $ne: "deposit" }, payer: { $ne: "" }, createdAt: { $gte: new Date(now.getTime() - WAITING_MS) },
  }).sort({ createdAt: 1 }).limit(20).lean();
  if (waiting.length === 0) return;
  let books = await loadBooks(host, now);
  for (const p of waiting) {
    const { pick } = judge(p, books);
    if (!pick || "answer" in pick) continue;
    // A booking's id carries the second it was made.
    const bookedAt = (id: string) => parseInt(id.slice(0, 8), 16) * 1000;
    if (!pick.stayIds.every((id) => bookedAt(id) > new Date(p.createdAt).getTime())) continue;
    const done = await settle(host, String(p._id), pick, now);
    if (!done.confirmed) continue;
    await pushToHost(String(host._id), {
      title: `$${Number.isInteger(p.amount) ? p.amount : p.amount.toFixed(2)} from ${p.payer}`, body: confirmedAlert(done), tag: `payment-${Date.now()}`, url: "/mag?open=payments",
    }, "payments").catch(() => undefined);
    books = await loadBooks(host, now);
  }
};
