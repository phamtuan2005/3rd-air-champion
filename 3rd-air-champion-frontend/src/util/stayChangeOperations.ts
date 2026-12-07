import axios from "axios";
const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

// A guest asking to move or cancel a stay they already have (backend
// route/stayChangeRoute). Only ever a REQUEST: the host moves or cancels the
// stay in TiMag, and nothing on the calendar changes until they do.

export type StayChangeKind = "reschedule" | "cancel";
export type StayChangeStatus = "pending" | "done" | "declined" | "withdrawn";

export interface StayChangeRequest {
  id: string;
  kind: StayChangeKind;
  /** The stay as booked: first night yyyy-MM-dd, room id, nights. */
  stayDate: string;
  room: string;
  duration: number;
  /** A reschedule's new first night and nights; "" and 0 for a cancel. */
  newDate: string;
  newDuration: number;
  note: string;
  status: StayChangeStatus;
  createdAt: string;
  updatedAt: string;
}

/** The host's view adds who asked. */
export interface HostStayChangeRequest extends StayChangeRequest {
  guestName: string;
  guestPhone: string;
}

export const sendStayChange = async (r: {
  host: string;
  guestPhone: string;
  kind: StayChangeKind;
  stayDate: string;
  room: string;
  duration: number;
  newDate?: string;
  newDuration?: number;
  note?: string;
}): Promise<StayChangeRequest> => (await axios.post(`${BACKEND_ENDPOINT}/stay-change/create`, r)).data;

export const fetchGuestStayChanges = async (host: string, phone: string): Promise<StayChangeRequest[]> => {
  const res = await axios.post(`${BACKEND_ENDPOINT}/stay-change/guest`, { host, phone });
  return Array.isArray(res.data) ? res.data : [];
};

export const withdrawStayChange = async (host: string, phone: string, id: string): Promise<StayChangeRequest> =>
  (await axios.post(`${BACKEND_ENDPOINT}/stay-change/withdraw`, { host, phone, id })).data;

// TiMag. The host is read from the token on the server, never sent.
export const fetchHostStayChanges = async (token: string): Promise<HostStayChangeRequest[]> => {
  const res = await axios.get(`${BACKEND_ENDPOINT}/stay-change-host`, { headers: { Authorization: `Bearer ${token}` } });
  return Array.isArray(res.data) ? res.data : [];
};

export const setHostStayChangeStatus = async (id: string, status: "pending" | "done" | "declined", token: string) =>
  (await axios.patch(`${BACKEND_ENDPOINT}/stay-change-host/status`, { id, status }, { headers: { Authorization: `Bearer ${token}` } })).data;
