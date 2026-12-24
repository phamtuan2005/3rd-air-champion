import axios from "axios";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

// The host's own Android phone texting tomorrow's guests their reminder by
// itself (backend route/reminderPhoneRoute). TiMag only turns it on and off
// and keeps the template on the account; the phone talks to the backend
// directly with its key.

/** Where the phone's automation asks for the next reminder. */
export const phoneNextUrl = () => new URL(`${BACKEND_ENDPOINT}/reminder-phone/next`, window.location.origin).toString();
// The second macro: texts the HOST when a guest sends a booking request. Same
// key, its own address (backend route/reminderPhoneRoute, /request-alert).
export const phoneRequestAlertUrl = () =>
  new URL(`${BACKEND_ENDPOINT}/reminder-phone/request-alert`, window.location.origin).toString();

// The third macro: passes on the bank's "sent you $75.00" text. Same key again
// (backend route/reminderPhoneRoute, /payment).
export const phonePaymentUrl = () =>
  new URL(`${BACKEND_ENDPOINT}/reminder-phone/payment`, window.location.origin).toString();

// The guest's confirmation, seconds after "Payment received". The server holds
// each ask up to 20 seconds until there is one (/confirmation).
export const phoneConfirmationUrl = () =>
  new URL(`${BACKEND_ENDPOINT}/reminder-phone/confirmation?wait=20`, window.location.origin).toString();

export const phoneAirbnbUrl = () =>
  new URL(`${BACKEND_ENDPOINT}/reminder-phone/airbnb`, window.location.origin).toString();
/** For the AirBnB APP's alerts only: a text must never be able to pass as one. */
export const phoneAirbnbAppUrl = () => `${phoneAirbnbUrl()}?from=app`;

export const fetchPhoneStatus = async (token: string): Promise<{ on: boolean; since: string | null }> =>
  (await axios.get(`${BACKEND_ENDPOINT}/reminder-phone-host/status`, auth(token))).data;

/** A new key, returned this once; any earlier key stops working. */
export const makePhoneKey = async (
  token: string,
  template: string,
  knowsRules: boolean,
): Promise<string> =>
  (await axios.post(`${BACKEND_ENDPOINT}/reminder-phone-host/key`, { confirm: true, template, knowsRules }, auth(token))).data.key;

export const turnPhoneOff = async (token: string) => {
  await axios.post(`${BACKEND_ENDPOINT}/reminder-phone-host/off`, {}, auth(token));
};

/** Keeps the account's copy of the template in step with this browser's. */
export const saveTemplateToAccount = async (token: string, template: string, knowsRules: boolean) => {
  await axios.put(`${BACKEND_ENDPOINT}/reminder-phone-host/template`, { template, knowsRules }, auth(token));
};
