import { useEffect, useRef, useState } from "react";
import { FaAirbnb, FaBell, FaBroom, FaCalendarCheck, FaCheck, FaDollarSign } from "react-icons/fa";
import { getToken } from "../../util/authSession";
import {
  AlertTopic,
  alertsOnHere,
  browserAlertSupport,
  fetchPushKey,
  sendTestAlert,
  setAlertTopics,
  toggleTopic,
  turnAlertsOff,
  turnAlertsOn,
} from "../../util/pushOperations";

// Phone alerts for this phone: what it buzzes for. Opened from "Alerts" in
// the main menu (NavBarDesktop, Tasks).
//
// It is per BROWSER, not per account: alerts go to this phone (or computer)
// once it says yes, and Cindy chooses on hers. Each phone picks its own
// (host, 2026-12-14): Cindy the cleaners' hours, Anh-Tuan the requests.
//
// The first version was a pill with two native checkboxes squeezed into the
// Requests and Staffing tab bars. The host called it bad and wanted it "not
// hidden somewhere in the requests" but a main menu item (2026-12-14). So it
// is one window, in one place, in the PickerModal style (icon, bold label,
// one line saying what it does), the way TiMag's other choices look.

type State = "loading" | "on" | "off" | "not-set-up" | "ios-needs-install" | "unsupported" | "blocked";

// A label for the server's list of alerting browsers, so a stale one can be
// recognised. Not used for anything else.
const deviceLabel = () => {
  const ua = navigator.userAgent;
  if (/Android/.test(ua)) return "Android phone";
  if (/iPhone|iPad|iPod/.test(ua)) return "iPhone";
  return "Computer";
};

const ROWS: { topic: AlertTopic; label: string; hint: string; Icon: typeof FaBell; accent: string }[] = [
  { topic: "requests", label: "Booking requests", hint: "When a guest asks to book", Icon: FaCalendarCheck, accent: "bg-sky-500" },
  { topic: "hours", label: "Cleaner hours", hint: "When a cleaner reports their hours", Icon: FaBroom, accent: "bg-teal-600" },
  { topic: "payments", label: "Payments received", hint: "When the bank says a guest paid", Icon: FaDollarSign, accent: "bg-emerald-600" },
  { topic: "airbnb", label: "AirBnB alerts", hint: "What TiMag found when AirBnB alerts you", Icon: FaAirbnb, accent: "bg-rose-500" },
];

const PhoneAlertsWindow = ({ onClose }: { onClose: () => void }) => {
  const token = getToken() ?? "";
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [topics, setTopics] = useState<AlertTopic[]>([]);
  // Every write here goes through this, so a double tap cannot send two.
  const writing = useRef(false);

  useEffect(() => {
    let live = true;
    (async () => {
      const support = browserAlertSupport();
      if (support !== "ok") return live && setState(support);
      try {
        const key = await fetchPushKey(token);
        if (!key.on) return live && setState("not-set-up");
        const heard = await alertsOnHere(token, deviceLabel());
        if (!live) return;
        setState(heard ? "on" : "off");
        setTopics(heard ?? []);
      } catch {
        if (live) setState("off");
      }
    })();
    return () => { live = false; };
  }, [token]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const write = async (fn: () => Promise<void>) => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setNote("");
    try {
      await fn();
    } catch {
      setNote("That did not work. Try again in a moment.");
    } finally {
      setBusy(false);
      writing.current = false;
    }
  };

  const test = async () => {
    const { sent } = await sendTestAlert(token).catch(() => ({ sent: 0 }));
    setNote(sent > 0 ? "A test alert is on its way." : "The test could not be sent. Turn alerts off and on again.");
  };

  // One tap on a row. Ticking the first row signs this phone up (the browser
  // asks for permission then) and sends a test, the proof it works now rather
  // than at the next guest. Unticking the last row signs it off.
  const flip = (topic: AlertTopic) =>
    write(async () => {
      if (state !== "on") {
        const turned = await turnAlertsOn(token, deviceLabel());
        if (turned.result !== "on") {
          if (turned.result === "blocked") setState("blocked");
          else if (turned.result === "not-set-up") setState("not-set-up");
          else setNote("Tap Allow when the browser asks.");
          return;
        }
        setState("on");
        // A new phone starts hearing everything; keep only the row tapped.
        setTopics(await setAlertTopics(token, [topic]));
        await test();
        return;
      }
      const next = toggleTopic(topics, topic);
      if (next.length === 0) {
        await turnAlertsOff(token);
        setState("off");
        setTopics([]);
        return;
      }
      setTopics(await setAlertTopics(token, next));
    });

  const on = state === "on" && topics.length > 0;
  const hint =
    state === "loading"
      ? "Checking this phone…"
      : state === "not-set-up"
        ? "Phone alerts are not set up on the server yet."
        : state === "ios-needs-install"
          ? "To get alerts on an iPhone, add TiMag to the Home Screen and open it from there."
          : state === "unsupported"
            ? "This browser cannot show alerts. Samsung Internet or Chrome on your phone can."
            : state === "blocked"
              ? "Alerts are blocked for TiMag. Allow notifications in the browser's site settings, then come back."
              : "";

  return (
    <div
      className="modal-type fixed inset-0 z-[400] flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xs overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-gray-100 px-4 py-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
            <FaBell size={14} className={on ? "text-green-600" : "text-gray-400"} />
            Alerts
          </h2>
          <p className="mt-0.5 text-xs text-gray-500">For this phone. Tap what it should buzz for.</p>
        </div>

        {hint ? (
          <p className="px-4 py-4 text-sm text-gray-700">{hint}</p>
        ) : (
          ROWS.map((r) => {
            const ticked = state === "on" && topics.includes(r.topic);
            return (
              <button
                key={r.topic}
                type="button"
                disabled={busy}
                onClick={() => flip(r.topic)}
                className={`flex w-full items-center gap-3 border-b border-gray-50 px-4 py-3 text-left transition-colors disabled:opacity-60 ${
                  ticked ? "bg-green-50 text-gray-900" : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white ${r.accent}`}>
                  <r.Icon size={14} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold leading-tight">{r.label}</span>
                  <span className="block text-[11px] leading-tight text-gray-500">{r.hint}</span>
                </span>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    ticked ? "border-green-600 bg-green-600 text-white" : "border-gray-300"
                  }`}
                >
                  {ticked && <FaCheck size={10} />}
                </span>
              </button>
            );
          })
        )}

        {note && <p className="px-4 pt-3 text-xs text-gray-600">{note}</p>}

        <div className="flex gap-2 p-3">
          {on && (
            <button
              type="button"
              disabled={busy}
              onClick={() => write(test)}
              className="flex-1 rounded-xl bg-gray-100 py-2.5 text-sm font-semibold text-gray-700 disabled:opacity-60"
            >
              Send a test
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl bg-gray-900 py-2.5 text-sm font-semibold text-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default PhoneAlertsWindow;
