import axios from "axios";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";
const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

// AirBnB's alerts to the host's phone and what TiMag found when it checked
// each one (backend util/airbnbAlerts, route/airbnbAlertHostRoute).

export interface AirbnbAlertRow {
  id: string;
  kind: "booked" | "request" | "cancelled" | "change" | "message" | "other";
  state: "checking" | "open" | "adding" | "done";
  headline: string;
  detail: string;
  /** The guest's own words, or AirBnB's. */
  words: string;
  guest: string;
  guests: number;
  /** A room's id, "" when the listing's name did not say. */
  room: string;
  listing: string;
  startDate: string; // yyyy-MM-dd, "" when not said
  nights: number; // 0 when not said
  canAdd: boolean;
  receivedAt: string;
}
export interface AirbnbAlertList {
  alerts: AirbnbAlertRow[];
  rooms: { id: string; name: string }[];
}

export const fetchAirbnbAlerts = async (token: string): Promise<AirbnbAlertList> => {
  const data = (await axios.get(`${BACKEND_ENDPOINT}/airbnb-alert-host`, auth(token))).data;
  // CloudFront answers a failed /api call with TiMag's own page and a 200.
  if (!Array.isArray(data?.alerts) || !Array.isArray(data?.rooms)) throw new Error("Not an alerts list");
  return data;
};

const post = async (id: string, what: string, body: object, token: string) => {
  try {
    return (await axios.post(`${BACKEND_ENDPOINT}/airbnb-alert-host/${id}/${what}`, body, auth(token))).data;
  } catch (err) {
    const said = axios.isAxiosError(err) ? err.response?.data?.error : "";
    throw new Error(said || "That did not work. Try again in a moment.");
  }
};

export interface AlertStay {
  room: string;
  startDate: string;
  nights: number;
  guest: string;
  guests: number;
}
export const addAlertStay = (id: string, stay: AlertStay, token: string) => post(id, "add", stay, token);
export const dismissAlert = (id: string, token: string) => post(id, "dismiss", {}, token);

/** The alerts waiting for the host: what the tab counts. */
export const alertsToHandle = (list: AirbnbAlertList) => list.alerts.filter((a) => a.state === "open");

/** What the form still needs before the stay can be added, "" when nothing. */
export const missingFromStay = (s: AlertStay): string => {
  if (!s.room) return "Pick the room.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.startDate)) return "Pick the check-in day.";
  if (!Number.isInteger(s.nights) || s.nights < 1) return "Say how many nights.";
  return "";
};
