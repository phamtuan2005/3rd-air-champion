import axios from "axios";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";
const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

// Requests still open, for the To Do (backend util/openRequests): the ones
// nobody has answered, and the ones booked on hold that wait for the money.

export interface OpenRequestStay {
  /** "" while the request is not answered. */
  id: string;
  room: string;
  color?: string;
  start: string; // yyyy-MM-dd
  /** 0 is a wish-list request. */
  nights: number;
  guests: number;
  owed: number;
}
export interface OpenRequest {
  id: string;
  waitsFor: "answer" | "payment";
  name: string;
  hasPhone: boolean;
  sentAt: string;
  stays: OpenRequestStay[];
  total: number;
  /** The soonest day the guest promised to pay by, yyyy-MM-dd, or "". Absent from an older server. */
  payBy?: string;
  /** When the host last tapped "Text reminder". */
  remindedAt?: string | null;
}

export const fetchOpenRequests = async (token: string): Promise<OpenRequest[]> => {
  const data = (await axios.get(`${BACKEND_ENDPOINT}/payment-host/requests`, auth(token))).data;
  // CloudFront answers a failed /api call with TiMag's own page and a 200, and
  // a server older than this screen does not know the address.
  if (!Array.isArray(data?.requests)) throw new Error("Not a requests list");
  return data.requests;
};

/** One tap: books what is not booked, marks every stay paid, texts the guest. */
export const markRequestPaid = async (r: OpenRequest, sender: string | undefined, token: string): Promise<{ willText: boolean }> => {
  try {
    return (await axios.post(`${BACKEND_ENDPOINT}/payment-host/requests/paid`, { id: r.id, total: r.total, sender }, auth(token))).data;
  } catch (err) {
    const said = axios.isAxiosError(err) ? err.response?.data?.error : "";
    throw new Error(said || "That did not work. Try again in a moment.");
  }
};

/** "Text reminder": the house phone texts the guest their rooms, total and promised day. */
export const sendPaymentReminder = async (r: OpenRequest, sender: string | undefined, token: string): Promise<void> => {
  try {
    await axios.post(`${BACKEND_ENDPOINT}/payment-host/requests/remind`, { id: r.id, sender }, auth(token));
  } catch (err) {
    const said = axios.isAxiosError(err) ? err.response?.data?.error : "";
    throw new Error(said || "That did not work. Try again in a moment.");
  }
};

/**
 * "Payment received" needs money to have been asked for: not a wish-list
 * request, and not family's $0 stay nobody has answered. A hold whose earlier
 * part payments cover it is at $0 too, and does need the tap.
 */
export const canBePaid = (r: OpenRequest) => r.stays.some((s) => s.nights > 0) && (r.waitsFor === "payment" || r.total > 0);
