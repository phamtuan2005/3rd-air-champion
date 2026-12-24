import axios from "axios";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

// The calendar addresses AirBnB imports, one per room, so AirBnB blocks by
// itself every night taken outside it (backend util/airbnbBlockFeed).
export const fetchBlockFeedAddresses = async (token: string): Promise<{ room: string; url: string }[]> => {
  const data = (await axios.get(`${BACKEND_ENDPOINT}/calendar-export-host`, { headers: { Authorization: `Bearer ${token}` } })).data;
  if (!Array.isArray(data?.rooms)) throw new Error("Not a list of addresses");
  return data.rooms;
};
