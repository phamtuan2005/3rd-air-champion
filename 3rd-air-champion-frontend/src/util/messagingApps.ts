// The chat apps TiBook's form offers besides a text (host, 2026-12-19: "for
// international guests, texting is a big problem"). A text from the host's US
// phone to a number abroad often never arrives, or the guest's SIM is off
// while they travel, but they read WhatsApp, Zalo, WeChat or Messenger over
// any Wi-Fi. The host's phone still texts as before; TiMag puts the same
// welcome and confirmation one tap away in the app the guest named
// (backend route/guestAppMessageRoute).
//
// The order is the form's: the most used worldwide first, then the two the
// house's own guests (Vietnamese, Chinese) live on.

export type MessagingApp = "whatsapp" | "zalo" | "wechat" | "messenger";

export const MESSAGING_APPS: { app: MessagingApp; label: string; needsId: boolean }[] = [
  { app: "whatsapp", label: "WhatsApp", needsId: false },
  { app: "zalo", label: "Zalo", needsId: false },
  // WeChat and Messenger cannot find a person by phone number from a link,
  // so the guest gives their WeChat ID or Messenger username.
  { app: "wechat", label: "WeChat", needsId: true },
  { app: "messenger", label: "Messenger", needsId: true },
];

export const messagingAppLabel = (app: string): string =>
  MESSAGING_APPS.find((a) => a.app === app)?.label ?? "";

export const appNeedsId = (app: string): boolean =>
  MESSAGING_APPS.find((a) => a.app === app)?.needsId ?? false;

// The number with its country code and nothing else: stored phones carry no
// +1 (util/formatPhone), so ten bare digits are American, and a number typed
// with + keeps its own country. Not ten digits starting 0 or 1: no US area
// code does, and "0901234567" is a Vietnamese mobile typed the home way.
const internationalDigits = (phone: string): string => {
  const raw = (phone ?? "").trim();
  const digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+")) return digits;
  return /^[2-9]\d{9}$/.test(digits) ? `1${digits}` : digits;
};

/**
 * Where the host's tap goes, with the message filled in where the app allows
 * it. Only WhatsApp takes the text in its link; for the others TiMag copies
 * the message first, so the host pastes it in the chat that opens.
 * "" when there is nothing to open — WeChat has no link to a person.
 */
export const messagingAppLink = (app: string, phone: string, id: string, message: string): string => {
  switch (app) {
    case "whatsapp": {
      const n = internationalDigits(phone);
      return n ? `https://wa.me/${n}${message ? `?text=${encodeURIComponent(message)}` : ""}` : "";
    }
    case "zalo": {
      // Zalo's links take a Vietnamese number in its home form, 0 and nine
      // digits — "+84 90 123 4567" is zalo.me/0901234567.
      const n = internationalDigits(phone);
      if (!n) return "";
      return `https://zalo.me/${n.startsWith("84") ? `0${n.slice(2)}` : n}`;
    }
    case "messenger": {
      const handle = (id ?? "").trim().replace(/^@/, "");
      return handle ? `https://m.me/${encodeURIComponent(handle)}` : "";
    }
    default:
      return "";
  }
};

/** Whether the host must paste the message themselves after the tap. */
export const appTakesMessageInLink = (app: string): boolean => app === "whatsapp";
