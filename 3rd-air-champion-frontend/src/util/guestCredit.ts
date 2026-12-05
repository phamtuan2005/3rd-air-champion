import axios from "axios";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

// A guest's credit: money the house owes them (Alaa's $25 for being moved
// from King and Queen to Chill, 2026-12-05). It belongs to the GUEST, never to
// a stay — TiBook shows it beside what they owe, and the host edits or removes
// it in TiMag once it is used (see the backend's util/guestCredit for why).
export interface GuestCredit {
  credit: number; // dollars the guest has now
  note: string; // why, in the host's words
}

const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

export const fetchGuestCredit = async (guestId: string, token: string): Promise<GuestCredit> =>
  (await axios.get(`${BACKEND_ENDPOINT}/guest/credit/${guestId}`, auth(token))).data;

// SETS the credit to `amount` (not adds): a typo is fixed by typing the right
// number, and 0 removes it.
export const setGuestCredit = async (
  guestId: string,
  amount: number,
  note: string,
  token: string,
): Promise<GuestCredit> => {
  const response = await axios.put(`${BACKEND_ENDPOINT}/guest/credit`, { id: guestId, amount, note }, auth(token));
  // CloudFront answers an unknown /api/* path with index.html and a 200, so
  // check it is really the credit that came back.
  if (typeof response.data?.credit !== "number") throw new Error("Credit was not saved");
  return response.data;
};
