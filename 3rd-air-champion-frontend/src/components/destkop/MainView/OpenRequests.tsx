import { useRef, useState } from "react";
import { addDays, format } from "date-fns";
import { firstName } from "../../../util/firstName";
import { getRoomColor } from "../../../util/getRoomColor";
import { dollars } from "../../../util/paymentOperations";
import { OpenRequest, canBePaid, markRequestPaid, sendPaymentReminder } from "../../../util/openRequestOperations";

// The requests still open (host, 2026-12-24: "I want to have the pending
// request appear to ToDo"). One tap on "Payment received" confirms every stay
// in it and the phone texts the guest: the host asked for no second question,
// so the button says beforehand that it texts.

interface Props {
  requests: OpenRequest[];
  /** What the last tap did. Said above the list, since its card has left it. */
  done: string;
  token: string;
  senderName?: string;
  /** A request was paid (and what to say about it), or has changed: read the list and the calendar again. */
  onChanged: (done?: string) => void;
  /** Opens Requests, where a request is accepted or declined. */
  onOpenRequests?: () => void;
}

const OpenRequests = ({ requests, done, token, senderName, onChanged, onOpenRequests }: Props) => (
  <div className="flex flex-col gap-2">
    {done && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-center text-sm font-semibold text-emerald-800">{done}</p>}
    {requests.map((r) => (
      <RequestCard
        // Starts afresh when what is left of a request changes.
        key={`${r.id}|${r.waitsFor}|${r.stays.length}|${r.total}`}
        request={r}
        token={token}
        senderName={senderName}
        onPaid={(willText) => {
          const name = firstName(r.name);
          onChanged(willText ? `${name} is confirmed. Your phone texts them now.` : `${name} is confirmed. No phone number to text.`);
        }}
        onFailed={() => onChanged()}
        onOpenRequests={onOpenRequests}
      />
    ))}
  </div>
);

const RequestCard = ({
  request: r,
  token,
  senderName,
  onPaid,
  onFailed,
  onOpenRequests,
}: {
  request: OpenRequest;
  token: string;
  senderName?: string;
  onPaid: (willText: boolean) => void;
  onFailed: () => void;
  onOpenRequests?: () => void;
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The ref stops a double tap; the state only greys the button a frame later.
  // Never cleared after a success: the card is on its way out of the list.
  const writing = useRef(false);
  const answer = r.waitsFor === "answer";
  // "Text reminder" (host, 2026-12-24): the phone texts the guest their rooms,
  // total and the day they promised. Shown sent until the list is read again.
  const [reminding, setReminding] = useState(false);
  const [reminded, setReminded] = useState<string | null>(r.remindedAt ?? null);
  const remind = async () => {
    if (reminding) return;
    setReminding(true);
    setError("");
    try {
      await sendPaymentReminder(r, senderName, token);
      setReminded(new Date().toISOString());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReminding(false);
    }
  };

  const paid = async () => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError("");
    try {
      onPaid((await markRequestPaid(r, senderName, token)).willText);
    } catch (e) {
      setError((e as Error).message);
      writing.current = false;
      setBusy(false);
      onFailed();
    }
  };

  return (
    <div className={`rounded-xl border bg-white px-3 py-3 shadow-sm ${answer ? "border-amber-300" : "border-gray-200"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-base font-bold text-gray-900">{r.name}</p>
          <p className={`text-sm font-semibold ${answer ? "text-amber-700" : "text-gray-500"}`}>
            {answer ? "Waiting for your answer" : "Booked, not paid yet"}
          </p>
          <p className="text-xs text-gray-400">Sent {format(new Date(r.sentAt), "EEE, MMM d, h:mm a")}</p>
          {!answer && r.payBy && (
            <p className="text-sm font-semibold text-indigo-700">
              Promised to pay by {format(new Date(`${r.payBy}T00:00:00`), "EEE, MMM d")}
            </p>
          )}
        </div>
        {r.total > 0 && <p className="shrink-0 text-lg font-bold tabular-nums text-gray-900">{dollars(r.total)}</p>}
      </div>

      <div className="mt-2 flex flex-col gap-1">
        {r.stays.map((s, i) => {
          const from = new Date(`${s.start}T00:00:00`);
          return (
            <div key={`${s.start}|${s.room}|${i}`} className="flex items-center gap-2 text-sm text-gray-700">
              <span className={`${getRoomColor(s.room, s.color)} shrink-0 rounded-md px-2 py-0.5 text-xs font-bold text-black`}>{s.room}</span>
              {s.nights > 0 ? (
                <span className="min-w-0">
                  {format(from, "EEE, MMM d")} to {format(addDays(from, s.nights), "MMM d")} · {s.nights} night{s.nights === 1 ? "" : "s"}
                </span>
              ) : (
                <span className="min-w-0">{format(from, "EEE, MMM d")} · wish list</span>
              )}
            </div>
          );
        })}
      </div>

      {error && <p className="mt-2 text-sm font-semibold text-red-600">{error}</p>}

      <div className="mt-3 flex flex-col gap-2">
        {canBePaid(r) && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={paid}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
            >
              {busy ? "Saving…" : "Payment received"}
            </button>
            <p className="text-center text-xs text-gray-500">
              {answer ? "Books" : "Confirms"} {r.stays.length === 1 ? "the stay" : `all ${r.stays.length} stays`}
              {r.hasPhone ? ` and texts ${firstName(r.name)}` : ". No phone number to text"}
            </p>
          </>
        )}
        {!answer && r.hasPhone && (
          <>
            <button
              type="button"
              disabled={busy || reminding}
              onClick={remind}
              className="w-full rounded-xl border border-gray-300 bg-white py-2.5 text-sm font-bold text-gray-700 disabled:opacity-60"
            >
              {reminding ? "Sending…" : reminded ? "Text reminder again" : "Text reminder"}
            </button>
            {reminded && (
              <p className="text-center text-xs text-gray-500">
                Reminder texted {format(new Date(reminded), "EEE, MMM d, h:mm a")}
              </p>
            )}
          </>
        )}
        {answer && onOpenRequests && (
          <button
            type="button"
            disabled={busy}
            onClick={onOpenRequests}
            className="w-full rounded-xl border border-gray-300 bg-white py-2.5 text-sm font-bold text-gray-700 disabled:opacity-60"
          >
            Accept or decline
          </button>
        )}
      </div>
    </div>
  );
};

export default OpenRequests;
