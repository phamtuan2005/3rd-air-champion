import { useEffect, useState } from "react";
import { fetchGuestAppMessage } from "../../util/bookingRequestOperations";
import { appTakesMessageInLink, messagingAppLabel, messagingAppLink } from "../../util/messagingApps";

// The chat app a guest named on TiBook's form, with one tap to send them the
// welcome and confirmation there (host, 2026-12-19: a text to a guest abroad
// is a "big problem"). The host's phone has already texted; this is for the
// guest that text may never reach.
//
// The message is fetched when the row shows, not on the tap: a phone browser
// (the host is on Samsung Internet) blocks a new tab opened after a wait, and
// copying to the clipboard needs the tap itself too.
//
// WhatsApp takes the message in its link. Zalo and Messenger open the guest's
// chat with the message copied to paste. WeChat has no link to a person, so
// it copies the message and says the ID to add them by.

interface Props {
  requestId: string;
  app: string;
  id: string;
  phone: string;
  token: string;
}

const GuestAppMessageButton = ({ requestId, app, id, phone, token }: Props) => {
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const label = messagingAppLabel(app);

  useEffect(() => {
    if (!label) return;
    let live = true;
    fetchGuestAppMessage(requestId, token)
      .then((m) => live && setMessage(m))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [requestId, token, label]);

  if (!label) return null;

  const send = (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = message ?? "";
    const link = messagingAppLink(app, phone, id, text);
    if (text && !appTakesMessageInLink(app)) navigator.clipboard?.writeText(text).catch(() => {});
    if (link) window.open(link, "_blank", "noopener");
    if (app === "wechat") setNote(text ? `Message copied — add ${id || "them"} in WeChat and paste it.` : `Add ${id || "them"} in WeChat.`);
    else if (text && !appTakesMessageInLink(app)) setNote(`Message copied — paste it in ${label}.`);
    else setNote("");
  };

  return (
    <div className="flex flex-col items-start gap-0.5" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={send}
        className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-700 ring-1 ring-sky-200 hover:bg-sky-100"
      >
        {message ? `Send confirmation on ${label}` : `Message on ${label}`}
        {id && app !== "whatsapp" && app !== "zalo" && <span className="font-normal text-sky-600">· {id}</span>}
      </button>
      {note && <span className="text-[11px] text-gray-500">{note}</span>}
    </div>
  );
};

export default GuestAppMessageButton;
