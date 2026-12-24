import axios from "axios";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";
const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

// The calendar addresses AirBnB imports, one per room, so AirBnB blocks by
// itself every night taken outside it (backend util/airbnbBlockFeed).
export interface BlockFeedRoom {
  id: string;
  room: string;
  url: string;
  /** Something taken tonight or tomorrow, which AirBnB should not wait hours to read. */
  soon: boolean;
  /** The host has tapped Refresh on AirBnB since those nights were taken. */
  refreshed: boolean;
}

export const fetchBlockFeedAddresses = async (token: string): Promise<BlockFeedRoom[]> => {
  const data = (await axios.get(`${BACKEND_ENDPOINT}/calendar-export-host`, auth(token))).data;
  if (!Array.isArray(data?.rooms)) throw new Error("Not a list of addresses");
  return data.rooms;
};

/** Rooms with tonight or tomorrow taken that AirBnB has not been told to read. */
export const toRefresh = (rooms: BlockFeedRoom[]) => rooms.filter((r) => r.soon && !r.refreshed).length;

export const markAirbnbRefreshed = async (roomId: string, token: string) => {
  await axios.post(`${BACKEND_ENDPOINT}/calendar-export-host/${roomId}/refreshed`, {}, auth(token));
};
