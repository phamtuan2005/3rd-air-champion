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
  /** TiMag put the stay on the calendar from this alert and can take it off again. */
  canFree?: boolean;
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
/** They were only asking: takes the stay TiMag entered off the calendar. */
export const freeAlertNight = (id: string, token: string) => post(id, "free", {}, token);
export const setAlertGuests = (id: string, guests: number, token: string) => post(id, "guests", { guests }, token);
export const dismissAlert = (id: string, token: string) => post(id, "dismiss", {}, token);

/**
 * The alerts the host can act on: what the tab counts. One still being checked
 * is among them when its stay can be added, so a guest's message is a card with
 * its buttons the moment it arrives, not ten minutes later (host, 2026-12-24).
 */
export const alertsToHandle = (list: AirbnbAlertList) =>
  list.alerts.filter((a) => a.state === "open" || (a.state === "checking" && a.canAdd));

/**
 * The alerts shown as cards: those, and a stay TiMag has just put in, which asks
 * nothing of the host but can be undone or given its number of guests.
 */
export const alertCards = (list: AirbnbAlertList) => {
  const waiting = alertsToHandle(list);
  return list.alerts.filter((a) => waiting.includes(a) || a.canFree);
};

/** What the form still needs before the stay can be added, "" when nothing. */
export const missingFromStay = (s: AlertStay): string => {
  if (!s.room) return "Pick the room.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.startDate)) return "Pick the check-in day.";
  if (!Number.isInteger(s.nights) || s.nights < 1) return "Say how many nights.";
  return "";
};
