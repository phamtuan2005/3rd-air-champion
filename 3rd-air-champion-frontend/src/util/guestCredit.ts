import axios from "axios";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

// A guest's credits: money the house owes them (Alaa's $25 for being moved
// from King and Queen to Chill, 2026-12-05). They belong to the GUEST, never to
// a stay. Every credit is kept — used or not — so the host can see and manage
// each one; TiBook shows the guest only the total not yet used.
export interface CreditEntry {
  id: string;
  amount: number;
  note: string; // why, in the host's words
  givenOn: string; // yyyy-MM-dd
  used: boolean;
  usedOn: string; // yyyy-MM-dd, or "" while unused
}

export interface GuestCredits {
  credits: CreditEntry[]; // newest first
  unused: number; // what TiBook shows the guest
}

const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

// CloudFront answers an unknown /api/* path with index.html and a 200, so
// every answer is checked to really be the credits.
const checked = (data: any): GuestCredits => {
  if (!Array.isArray(data?.credits)) throw new Error("Credit was not saved");
  return data;
};

export const fetchGuestCredits = async (guestId: string, token: string) =>
  checked((await axios.get(`${BACKEND_ENDPOINT}/guest/credit/${guestId}`, auth(token))).data);

export const giveGuestCredit = async (guestId: string, amount: number, note: string, token: string) =>
  checked((await axios.post(`${BACKEND_ENDPOINT}/guest/credit`, { id: guestId, amount, note }, auth(token))).data);

// Fix an amount or a reason, or mark used / not used.
export const changeGuestCredit = async (
  guestId: string,
  creditId: string,
  change: { amount?: number; note?: string; used?: boolean },
  token: string,
) =>
  checked(
    (await axios.patch(`${BACKEND_ENDPOINT}/guest/credit`, { id: guestId, creditId, ...change }, auth(token))).data,
  );

export const removeGuestCredit = async (guestId: string, creditId: string, token: string) =>
  checked((await axios.delete(`${BACKEND_ENDPOINT}/guest/credit/${guestId}/${creditId}`, auth(token))).data);
