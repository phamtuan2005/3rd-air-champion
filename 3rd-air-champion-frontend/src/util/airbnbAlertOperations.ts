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
  /** A cancelled stay TiMag was not certain about: still on the calendar. */
  canRemove?: boolean;
  /** A cancelled stay TiMag took off, that can go back if they are coming after all. */
  canPutBack?: boolean;
  /** A cancellation's note: its fee can be changed here. */
  hasFee?: boolean;
  /** What counts in the profit for the cancellation now, 0 for nothing. */
  fee?: number;
  /** What the cancelled stay itself was going to pay, 0 when TiMag never had it. */
  payout?: number;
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
/** The host says the cancelled stay is this one: takes it off the calendar. */
export const removeCancelledStay = (id: string, token: string) => post(id, "remove", {}, token);
/** They are coming after all: puts the cancelled stay back as it was. */
export const putStayBack = (id: string, token: string) => post(id, "restore", {}, token);
/** What AirBnB paid for the cancellation, counted in the profit as a guest charge. 0 takes it out. */
export const setCancellationFee = (id: string, amount: number, token: string) => post(id, "fee", { amount }, token);
export const dismissAlert = (id: string, token: string) => post(id, "dismiss", {}, token);

/**
 * The alerts the host can act on: what the tab counts. One still being checked
 * is among them when its stay can be added, so a guest's message is a card with
 * its buttons the moment it arrives, not ten minutes later (host, 2026-12-24).
 */
export const alertsToHandle = (list: AirbnbAlertList) =>
  list.alerts.filter((a) => a.state === "open" || (a.state === "checking" && a.canAdd));

/**
 * The alerts shown as cards: those, a stay TiMag has just put in, which asks
 * nothing of the host but can be undone or given its number of guests, and a
 * cancellation, whose fee can be changed.
 */
export const alertCards = (list: AirbnbAlertList) => {
  const waiting = alertsToHandle(list);
  return list.alerts.filter((a) => waiting.includes(a) || a.canFree || a.hasFee || a.canPutBack);
};

/**
 * The amount typed as a cancellation fee, null when it is not one yet. 0 is one:
 * AirBnB gave the guest everything back. Cents are kept, they are the real
 * figure. "$1,204.50" is how AirBnB's page copies.
 */
export const feeTyped = (text: string): number | null => {
  const plain = text.replace(/[$,\s]/g, "");
  return /^\d+(\.\d{0,2})?$/.test(plain) ? Number(plain) : null;
};

/** What a cancellation counts for in the profit, and where the figure is from. */
export const feeInWords = ({ fee = 0, payout = 0 }: Pick<AirbnbAlertRow, "fee" | "payout">): string => {
  if (fee > 0 && fee === payout) return `$${fee.toFixed(2)} was added to your profit. It is the stay's payout, so change it if AirBnB pays less.`;
  if (fee > 0) return `$${fee.toFixed(2)} counts in your profit for this.`;
  return payout > 0 ? "No fee counts in your profit for this." : "No fee was added, because TiMag has no payout for the stay.";
};

/** What the form still needs before the stay can be added, "" when nothing. */
export const missingFromStay = (s: AlertStay): string => {
  if (!s.room) return "Pick the room.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.startDate)) return "Pick the check-in day.";
  if (!Number.isInteger(s.nights) || s.nights < 1) return "Say how many nights.";
  return "";
};
