import axios from "axios";
const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

// TiMag's phone alerts for new booking requests: this browser asks its push
// service for an address, hands it to the server (backend route/pushRoute),
// and the server sends there whenever a guest sends a request — so the phone
// buzzes with TiMag closed. The service worker shows it (public/push-sw.js).

const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });

/**
 * Why alerts can or cannot be turned on in this browser, in the order a host
 * would hit them. Pure, so each case is tested without a browser.
 */
export type AlertSupport =
  | "ok"
  /** The browser has no web push at all (old browser, or an in-app webview). */
  | "unsupported"
  /** iPhone/iPad Safari only offers push to a TiMag added to the Home Screen. */
  | "ios-needs-install"
  /** The host said Block once; only the browser's site settings can undo it. */
  | "blocked";

export const alertSupport = (env: {
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  permission: string;
  isIOS: boolean;
  isStandalone: boolean;
}): AlertSupport => {
  // Checked before "unsupported": in an iPhone browser tab PushManager is
  // simply missing, and "not supported" would send the host looking for
  // another phone when adding TiMag to the Home Screen is all it takes.
  if (env.isIOS && !env.isStandalone) return "ios-needs-install";
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) return "unsupported";
  if (env.permission === "denied") return "blocked";
  return "ok";
};

export const browserAlertSupport = (): AlertSupport => {
  const nav = navigator as Navigator & { standalone?: boolean };
  return alertSupport({
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: typeof window !== "undefined" && "PushManager" in window,
    hasNotification: typeof Notification !== "undefined",
    permission: typeof Notification !== "undefined" ? Notification.permission : "default",
    // iPadOS reports itself as a Mac; the touch points give it away.
    isIOS: /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    isStandalone: window.matchMedia?.("(display-mode: standalone)").matches || nav.standalone === true,
  });
};

/**
 * The server's public VAPID key arrives as URL-safe base64; pushManager wants
 * the raw bytes. Padding is added back because atob refuses base64 without it.
 */
export const urlBase64ToUint8Array = (base64: string): Uint8Array<ArrayBuffer> => {
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
};

/**
 * Whether a browser's existing subscription was made with this key. If the
 * server's VAPID keys are ever regenerated, the old subscription can never be
 * pushed to again (the push service answers 403), so reusing it would show
 * "Alerts on" while nothing arrives. Unknown (null) counts as different.
 */
export const sameServerKey = (existing: ArrayBuffer | null | undefined, wanted: Uint8Array): boolean => {
  if (!existing) return false;
  const a = new Uint8Array(existing);
  return a.length === wanted.length && a.every((b, i) => b === wanted[i]);
};

export const fetchPushKey = async (token: string): Promise<{ on: boolean; publicKey?: string }> =>
  (await axios.get(`${BACKEND_ENDPOINT}/push/key`, auth(token))).data;

const registration = () => navigator.serviceWorker.ready;

/**
 * Whether the server's answer really is the server's. CloudFront answers an
 * /api path it cannot serve with index.html and a 200, so "no error" is not
 * proof of anything: only the JSON the route sends back is. Pure, for tests.
 */
export const serverSaidOn = (data: unknown): boolean =>
  typeof data === "object" && data !== null && (data as { on?: unknown }).on === true;

// What a phone can choose to hear (backend util/pushAlert PUSH_TOPICS), in
// the order the ticks show them. Each phone picks for itself (host,
// 2026-12-14): Cindy wants the cleaners' hours, Anh-Tuan the requests.
export type AlertTopic = "requests" | "hours" | "payments" | "airbnb";
export const ALERT_TOPICS: { topic: AlertTopic; label: string }[] = [
  { topic: "requests", label: "Booking requests" },
  { topic: "hours", label: "Cleaner hours" },
  { topic: "payments", label: "Payments received" },
  { topic: "airbnb", label: "AirBnB alerts" },
];

/** The topics in the server's answer; anything else is none. */
export const topicsFrom = (data: unknown): AlertTopic[] => {
  const t = (data as { topics?: unknown })?.topics;
  return Array.isArray(t) ? ALERT_TOPICS.map((a) => a.topic).filter((x) => t.includes(x)) : [];
};

/** One topic switched on or off, keeping the ticks in their usual order. */
export const toggleTopic = (topics: AlertTopic[], topic: AlertTopic): AlertTopic[] =>
  ALERT_TOPICS.map((a) => a.topic).filter((x) => (x === topic ? !topics.includes(x) : topics.includes(x)));

const saveOnServer = async (token: string, subscription: PushSubscription, who: string): Promise<AlertTopic[]> => {
  const res = await axios.post(`${BACKEND_ENDPOINT}/push/subscribe`, { subscription: subscription.toJSON(), who }, auth(token));
  if (!serverSaidOn(res.data)) throw new Error("The server did not save this phone.");
  return topicsFrom(res.data);
};

/** Saves what THIS phone hears; returns what the server now has. */
export const setAlertTopics = async (token: string, topics: AlertTopic[]): Promise<AlertTopic[]> => {
  const sub = await (await registration()).pushManager.getSubscription();
  if (!sub) throw new Error("This phone is not signed up for alerts.");
  const res = await axios.post(`${BACKEND_ENDPOINT}/push/topics`, { endpoint: sub.endpoint, topics }, auth(token));
  if (!serverSaidOn(res.data)) throw new Error("The server did not save that.");
  return topicsFrom(res.data);
};

/**
 * Whether THIS browser gets alerts, checked with the server and not only the
 * browser. The first version said "on" whenever the browser held a push
 * subscription, and the host's phone showed "Alerts on" while the server had
 * no record of it (2026-12-14): nothing could ever reach it. So a subscription
 * the browser holds is saved again on every visit (an upsert on its endpoint,
 * harmless when it is already there), and only the server's yes counts as on.
 */
// null = not on here; otherwise what this phone hears.
export const alertsOnHere = async (token: string, who: string): Promise<AlertTopic[] | null> => {
  if (browserAlertSupport() !== "ok") return null;
  if (Notification.permission !== "granted") return null;
  const reg = await registration();
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return null;
  try {
    return await saveOnServer(token, sub, who);
  } catch {
    return null;
  }
};

/**
 * Asks for permission (the browser's own Allow / Block prompt), subscribes,
 * and saves the subscription on the server. Must be called from a tap: browsers
 * ignore a permission prompt that no person asked for.
 */
export const turnAlertsOn = async (
  token: string,
  who: string,
): Promise<{ result: "on"; topics: AlertTopic[] } | { result: "blocked" | "dismissed" | "not-set-up" }> => {
  const key = await fetchPushKey(token);
  if (!key.on || !key.publicKey) return { result: "not-set-up" };
  const permission = await Notification.requestPermission();
  if (permission === "denied") return { result: "blocked" };
  if (permission !== "granted") return { result: "dismissed" };
  const reg = await registration();
  const serverKey = urlBase64ToUint8Array(key.publicKey);
  let existing = await reg.pushManager.getSubscription();
  if (existing && !sameServerKey(existing.options?.applicationServerKey, serverKey)) {
    // Made under an old key: drop it and subscribe afresh. The server forgets
    // the old row the first time a push to it is refused.
    await existing.unsubscribe();
    existing = null;
  }
  const subscription =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: serverKey,
    }));
  return { result: "on", topics: await saveOnServer(token, subscription, who) };
};

export const turnAlertsOff = async (token: string): Promise<void> => {
  const reg = await registration();
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  // Server first: if that fails, the browser stays subscribed and the switch
  // still says On, which is the truth. The other order would leave the server
  // pushing to a browser that thinks it is off.
  await axios.post(`${BACKEND_ENDPOINT}/push/unsubscribe`, { endpoint: sub.endpoint }, auth(token));
  await sub.unsubscribe();
};

// `sent` is how many browsers the push service accepted the test for; anything
// that is not a number (CloudFront's index.html) counts as none.
export const sendTestAlert = async (token: string): Promise<{ sent: number }> => {
  const data = (await axios.post(`${BACKEND_ENDPOINT}/push/test`, {}, auth(token))).data;
  return { sent: typeof data?.sent === "number" ? data.sent : 0 };
};
