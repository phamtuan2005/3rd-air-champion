import axios from "axios";
import { PayWays } from "./payWays";
const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

export const createBookingRequest = async (request: {
  host: string;
  guestName: string;
  guestPhone: string;
  date: string;
  room: string;
  duration: number;
  numberOfGuests: number;
  notes?: string;
  // A chat app the guest is also on (util/messagingApps).
  messagingApp?: string;
  messagingId?: string;
}) => {
  const response = await axios.post(
    `${BACKEND_ENDPOINT}/booking-request/create`,
    request,
  );
  return response.data;
};

export const fetchBookingRequestsByHost = async (
  hostId: string,
  token: string,
) => {
  const response = await axios.post(
    `${BACKEND_ENDPOINT}/booking-request/get/host`,
    { hostId },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return response.data;
};

export const deleteBookingRequest = async (id: string, token: string) => {
  const response = await axios.post(
    `${BACKEND_ENDPOINT}/booking-request/delete`,
    { id },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return response.data;
};

export const fetchBookingRequestsByGuest = async (
  hostId: string,
  phone: string,
) => {
  const response = await axios.post(
    `${BACKEND_ENDPOINT}/booking-request/get/guest`,
    { hostId, phone },
  );
  return response.data;
};

export const fetchCalendarBookingsByGuest = async (
  calendarId: string,
  phone: string,
) => {
  const response = await axios.post(
    `${BACKEND_ENDPOINT}/booking-request/get/guest/calendar`,
    { calendarId, phone },
  );
  return response.data;
};

/** What the guest owes on held stays, and how to send it (backend util/howToPay). null: nothing held. */
export interface ToPay extends PayWays {
  total: number;
  credit: number;
  received: number;
  checkIns: string[];
}
export const fetchToPay = async (hostId: string, phone: string): Promise<ToPay | null> => {
  const response = await axios.post(`${BACKEND_ENDPOINT}/booking-request/to-pay`, { hostId, phone });
  return response.data && typeof response.data.total === "number" ? response.data : null;
};

export const updateBookingRequestStatus = async (
  id: string,
  status: string,
  token: string,
) => {
  console.log(id, status, token);
  const response = await axios.put(
    `${BACKEND_ENDPOINT}/booking-request/update/status`,
    { id, status },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return response.data;
};
export interface AirbnbPastStay {
  start: string; // first night, yyyy-MM-dd
  end: string; // checkout morning, yyyy-MM-dd
  nights: number;
  roomId: string;
  alias: string;
  // AirBnB's payout for the whole stay; 0 when none is on record.
  payout: number;
  // The reservation's page on AirBnB; "" when there is no code.
  url: string;
  // "phone": first name and the phone's last four digits both agree.
  // "name": a hand-entered AirBnB stay with no phone on record.
  matchedBy: "phone" | "name";
}

// A TiBook requester's earlier stays through AirBnB (backend util/airbnbHistory).
export const fetchAirbnbHistory = async (
  name: string,
  phone: string,
  token: string,
): Promise<AirbnbPastStay[]> => {
  const response = await axios.get(`${BACKEND_ENDPOINT}/guest/airbnb-history`, {
    params: { name, phone },
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
};

// The welcome and confirmation an auto-booked guest was texted, for the host to
// send again in the guest's chat app (backend route/guestAppMessageRoute).
// null when the server did not book the request itself.
export const fetchGuestAppMessage = async (requestId: string, token: string): Promise<string | null> => {
  const response = await axios.get(`${BACKEND_ENDPOINT}/guest-app-message/${requestId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return typeof response.data?.message === "string" ? response.data.message : null;
};
