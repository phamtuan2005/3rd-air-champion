import axios from "axios";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

// A guest's credit: money the house owes them (Alaa's $25 for being moved
// from King and Queen to Chill, 2026-12-05). The server takes it off their next
// stays by itself, as one per-stay fee line with this label and a negative
// amount — so every total already counts it. The label is how TiBook tells it
// apart from a loyalty discount; it must match the backend's CREDIT_FEE_LABEL
// (util/guestCredit.ts there).
export const CREDIT_FEE_LABEL = "Credit";

export interface GuestCredit {
  granted: number; // given in total
  used: number; // on their stays now
  left: number; // waiting for the next stay
  note: string; // why, in the host's words
}

const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

export const fetchGuestCredit = async (guestId: string, token: string): Promise<GuestCredit> =>
  (await axios.get(`${BACKEND_ENDPOINT}/guest/credit/${guestId}`, auth(token))).data;

// ADDS `amount` to what was given (negative takes some back) and puts it on
// their next stay at once.
export const giveGuestCredit = async (
  guestId: string,
  amount: number,
  note: string,
  token: string,
): Promise<GuestCredit> => {
  const response = await axios.post(`${BACKEND_ENDPOINT}/guest/credit`, { id: guestId, amount, note }, auth(token));
  // CloudFront answers an unknown /api/* path with index.html and a 200, so
  // check it is really the credit that came back.
  if (typeof response.data?.left !== "number") throw new Error("Credit was not saved");
  return response.data;
};
