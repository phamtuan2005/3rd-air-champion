import axios from "axios";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";
const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

// Payments the bank or Venmo texted the host's phone about, waiting to be
// matched to a held stay (backend route/paymentHostRoute).

export interface PaymentStay {
  id: string;
  room: string;
  start: string; // yyyy-MM-dd
  nights: number;
  owed: number;
  /** Accepted without a hold, so TiMag already calls it paid. Confirming records the money. */
  paid?: boolean;
}
export interface PaymentGuest {
  id: string;
  name: string;
  stays: PaymentStay[];
  partPaid: number;
  hasPhone: boolean;
}
export interface PaymentSuggestion {
  guestId: string;
  why: "remembered" | "name" | "request" | "first-name" | "partly" | "amount";
  stayIds: string[];
  fit: "exact" | "short" | "over" | "choose";
}
/** The payer's own, but not on hold: a request to answer, or a stay already marked paid. */
export interface PaymentKnownStay {
  kind: "request" | "paid";
  name: string;
  room: string;
  start: string; // yyyy-MM-dd
  nights: number;
  total: number;
}
export interface ReceivedPayment {
  id: string;
  payer: string;
  amount: number;
  note: string;
  text: string;
  receivedAt: string;
  /** A direct deposit, such as Airbnb's payout: news, and no guest's payment. */
  deposit?: boolean;
  suggestion: PaymentSuggestion | null;
  /** Missing from a server older than this screen. */
  known?: PaymentKnownStay[];
  /** The guest whose payment of this amount the host already marked received by hand. */
  marked?: string;
  /** Why it did not confirm itself, in the server's words. Missing from an older server. */
  waits?: string;
}
export interface PaymentsWaiting {
  payments: ReceivedPayment[];
  guests: PaymentGuest[];
}

export const fetchPayments = async (token: string): Promise<PaymentsWaiting> => {
  const data = (await axios.get(`${BACKEND_ENDPOINT}/payment-host`, auth(token))).data;
  // CloudFront answers a failed /api call with TiMag's own page and a 200.
  if (!Array.isArray(data?.payments) || !Array.isArray(data?.guests)) throw new Error("Not a payments list");
  return data;
};

const post = async (id: string, what: string, body: object, token: string) => {
  try {
    return (await axios.post(`${BACKEND_ENDPOINT}/payment-host/${id}/${what}`, body, auth(token))).data;
  } catch (err) {
    const said = axios.isAxiosError(err) ? err.response?.data?.error : "";
    throw new Error(said || "That did not work. Try again in a moment.");
  }
};

export const confirmPayment = (id: string, o: { guestId: string; stayIds: string[]; textGuest: boolean; sender?: string }, token: string): Promise<{ willText: boolean }> =>
  post(id, "confirm", o, token);
export const keepAsPart = (id: string, guestId: string, token: string) => post(id, "part", { guestId }, token);
export const dismissPayment = (id: string, token: string) => post(id, "dismiss", {}, token);

const cents = (n: number) => Math.round(n * 100);

/** What is left to pay on the ticked stays: 0 paid in full, below 0 too much. */
export const leftToPay = (payment: { amount: number }, guest: PaymentGuest, stayIds: string[]) =>
  (guest.stays.filter((s) => stayIds.includes(s.id)).reduce((sum, s) => sum + cents(s.owed), 0) -
    cents(payment.amount) -
    cents(guest.partPaid)) /
  100;

export const dollars = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
