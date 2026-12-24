import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { format } from "date-fns";
import { loadTemplate } from "../../../util/reminderTemplate";
import { fetchPhoneStatus, makePhoneKey, phoneConfirmationUrl, phoneNextUrl, phoneAirbnbUrl, phoneAirbnbAppUrl, phonePaymentUrl, phoneRequestAlertUrl, turnPhoneOff } from "../../../util/reminderPhoneOperations";

interface PhoneRemindersModalProps {
  token: string;
  onClose: () => void;
}

// Turning on the host's own Android phone texting tomorrow's guests their
// reminder at 7 AM, from its own number (host, 2026-12-11). The phone's
// automation app needs two things from here: the address to ask, and a key.
//
// The key hands out guests' phone numbers and the door code, so it is shown
// ONCE, right after it is made, and never again — the server keeps only its
// hash. Lose it and make a new one; the old one stops working at that moment.
// A key shown on every visit would be a key on every screen TiMag is open on.
const PhoneRemindersModal = ({ token, onClose }: PhoneRemindersModalProps) => {
  const [status, setStatus] = useState<{ on: boolean; since: string | null } | null>(null);
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    fetchPhoneStatus(token)
      .then(setStatus)
      .catch(() => setError("Could not check the phone setting. Please try again."));
  }, [token]);

  const make = async () => {
    const replacing = status?.on;
    if (
      !window.confirm(
        replacing
          ? "Make a new key? The phone's current key stops working now, so the phone needs the new one."
          : "Turn on texting from your phone? You'll get a key to put in the phone's automation app.",
      )
    )
      return;
    setError("");
    try {
      // The template comes along, so the phone uses this browser's wording
      // rather than the default.
      const { template, knowsRules } = loadTemplate();
      setKey(await makePhoneKey(token, template, knowsRules));
      setStatus({ on: true, since: new Date().toISOString() });
    } catch {
      setError("Could not make a key. Please try again.");
    }
  };

  const off = async () => {
    if (!window.confirm("Stop texting reminders from your phone? Its key stops working now.")) return;
    setError("");
    try {
      await turnPhoneOff(token);
      setKey("");
      setStatus({ on: false, since: null });
    } catch {
      setError("Could not turn it off. Please try again.");
    }
  };

  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
    } catch {
      setCopied("");
    }
  };

  const field = (label: string, value: string) => (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</span>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-md bg-gray-100 px-2 py-1.5 text-xs text-gray-900">{value}</code>
        <button
          type="button"
          onClick={() => copy(label, value)}
          className="shrink-0 rounded-lg border border-gray-300 px-2.5 py-1 text-sm font-semibold text-gray-700"
        >
          {copied === label ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );

  return createPortal(
    <div className="modal-type fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-3">
      <div className="flex w-full max-w-md flex-col gap-3 rounded-xl bg-white p-4 shadow-lg">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Text reminders from my phone</h2>
            <p className="text-sm text-gray-500">
              Your Android phone texts each guest their reminder at 7 AM, California time, the day before they arrive.
            </p>
          </div>
          <button onClick={onClose} className="px-2 text-2xl leading-none text-gray-400" aria-label="Close">
            &times;
          </button>
        </div>

        {status === null && !error && <p className="text-sm text-gray-400">Checking…</p>}

        {status && (
          <p className={`text-sm font-semibold ${status.on ? "text-green-700" : "text-gray-600"}`}>
            {status.on
              ? `On${status.since ? ` since ${format(new Date(status.since), "MMM d")}` : ""}. Reminders it sends are ticked "Sent by Phone".`
              : "Off. Reminders are sent from the To Do by hand."}
          </p>
        )}

        {key && (
          <div className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
            <p className="text-sm font-semibold text-amber-800">
              Put these in the phone's automation app now. The key is shown only this once.
            </p>
            {field("Address", phoneNextUrl())}
            {field("Key", key)}
            {/* The same key works for the macro that texts YOU about new
                booking requests; only its address differs. */}
            {field("Request texts address", phoneRequestAlertUrl())}
            <p className="text-xs text-amber-800">
              Anyone with the key can get tomorrow's guests' phone numbers and the door code. Keep it only in the
              phone app. If it gets out, make a new key here.
            </p>
          </div>
        )}

        {/* Shown whenever the phone is on, not only with a new key: the phone
            already holds a key, and making another would stop its other macros. */}
        {status?.on && field("Payment texts address", phonePaymentUrl())}
        {status?.on && field("Guest confirmations address", phoneConfirmationUrl())}
        {status?.on && field("AirBnB texts address", phoneAirbnbUrl())}
        {/* Its own address: only this one may say an alert came from AirBnB's
            app, the one source a stranger cannot write (util/airbnbAlertText). */}
        {status?.on && field("AirBnB app alerts address", phoneAirbnbAppUrl())}

        {error && <p className="text-sm text-red-600">{error}</p>}

        {status && (
          <div className="flex justify-end gap-2">
            {status.on && (
              <button onClick={off} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700">
                Turn off
              </button>
            )}
            <button onClick={make} className="rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-semibold text-white">
              {status.on ? "Make a new key" : "Turn on"}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};

export default PhoneRemindersModal;
