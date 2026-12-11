import axios from "axios";
import { Deal } from "./lastMinuteDeal";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

/** The deals a guest can still take. TiBook and TiMag both read these. */
export const fetchDeals = async (host: string, token: string): Promise<Deal[]> =>
  (await axios.post(`${BACKEND_ENDPOINT}/last-minute-deal/list`, { host }, auth(token))).data;

/** Host and cohosts only; the server takes the house from the token. */
export const setDeal = async (token: string, roomId: string, night: string, price: number): Promise<Deal> =>
  (await axios.put(`${BACKEND_ENDPOINT}/last-minute-deal/set`, { roomId, night, price }, auth(token))).data;

export const clearDeal = async (token: string, roomId: string, night: string) => {
  await axios.post(`${BACKEND_ENDPOINT}/last-minute-deal/clear`, { roomId, night }, auth(token));
};
