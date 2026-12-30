import { useRef, useState } from "react";
import { addDays, format } from "date-fns";
import {
  AirbnbAlertList,
  AirbnbAlertRow,
  AlertStay,
  addAlertStay,
  alertCards,
  dismissAlert,
  feeInWords,
  feeTyped,
  freeAlertNight,
  missingFromStay,
  putStayBack,
  removeCancelledStay,
  setAlertGuests,
  setCancellationFee,
} from "../../../util/airbnbAlertOperations";
import SwipeToDelete from "../../shared/SwipeToDelete";
import { DANGER_BUTTON } from "../../shared/dangerButton";

// What AirBnB's alerts came to (host, 2026-12-24: "Any AirBnB alert should come
// to TiMag and TiMag should check what's going on").
//
// On top, the ones the host may act on: stays TiMag has just put on the calendar
// from an alert (one tap frees the night when the guest was only asking), those
// it could not put in by itself, and a cancellation, whose stay TiMag has taken
// off and whose payout it has counted as the fee, for the host to change (host,
// 2026-12-30: "Just add the fee and note in the AirBnB tab"). Under them, in one
// line each, the alerts that needed nothing, so the host can see that they did
// arrive.

interface Props {
  data: AirbnbAlertList;
  token: string;
  /** Something changed: read the list again, and the calendar when a stay went in or out. */
  onChanged: (calendar: boolean) => void;
}

const AirbnbAlerts = ({ data, token, onChanged }: Props) => {
  const waiting = alertCards(data);
  const rest = data.alerts.filter((a) => !waiting.includes(a));
  // Host, 2026-12-24: swipe left for Delete, then "one more popup to ask for
  // sure". The swipe is the only way to it, as on a cleaner's Pay tab.
  const [deleteAsk, setDeleteAsk] = useState<AirbnbAlertRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const remove = async (a: AirbnbAlertRow) => {
    setDeleting(true);
    setDeleteError("");
    try {
      await dismissAlert(a.id, token);
      setDeleteAsk(null);
      onChanged(false);
    } catch (err: any) {
      setDeleteError(err?.message || "That did not work. Try again in a moment.");
    } finally {
      setDeleting(false);
    }
  };
  const line = (a: AirbnbAlertRow) => (
    <div className="bg-white py-2">
      <p className="text-sm font-semibold text-gray-800">{a.headline}</p>
      <p className="text-xs text-gray-500">
        {a.detail || (a.state === "done" ? "" : "Checking AirBnB's calendar. This takes about 10 minutes.")}
      </p>
      <p className="text-xs text-gray-400">{format(new Date(a.receivedAt), "EEE, MMM d, h:mm a")}</p>
    </div>
  );
  return (
    <div className="mb-3 flex flex-col gap-2">
      {waiting.map((a) => (
        <AlertCard key={a.id} alert={a} rooms={data.rooms} token={token} onChanged={onChanged} />
      ))}
      {rest.length > 0 && (
        <div className="rounded-xl border border-gray-200 bg-white px-3 py-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Checked lately</p>
          {rest.map((a) =>
            // One still being checked is not offered: the check would bring it back.
            a.state === "done" ? (
              <SwipeToDelete key={a.id} className="border-b border-gray-50 last:border-0" onDelete={() => setDeleteAsk(a)}>
                {line(a)}
              </SwipeToDelete>
            ) : (
              <div key={a.id} className="border-b border-gray-50 last:border-0">
                {line(a)}
              </div>
            ),
          )}
        </div>
      )}
      {deleteAsk && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4" onClick={() => setDeleteAsk(null)}>
          <div className="w-full max-w-xs rounded-2xl bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <p className="text-base font-bold text-gray-900">Delete this alert?</p>
            <p className="mt-1 text-sm text-gray-600">
              "{deleteAsk.headline}" goes off the list. The calendar stays as it is.
            </p>
            {deleteError && <p className="mt-2 text-sm text-red-600">{deleteError}</p>}
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteAsk(null)}
                className="rounded-lg px-3 py-1.5 text-sm font-semibold text-gray-600 hover:bg-gray-100"
              >
                Keep
              </button>
              <button type="button" disabled={deleting} onClick={() => remove(deleteAsk)} className={DANGER_BUTTON}>
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const AlertCard = ({
  alert,
  rooms,
  token,
  onChanged,
}: { alert: AirbnbAlertRow; rooms: AirbnbAlertList["rooms"] } & Omit<Props, "data">) => {
  const [adding, setAdding] = useState(false);
  const [stay, setStay] = useState<AlertStay>({
    room: alert.room,
    startDate: alert.startDate,
    nights: alert.nights,
    guest: alert.guest,
    guests: Math.max(1, alert.guests),
  });
  // The fee being typed, null while the note only says it.
  const [fee, setFee] = useState<string | null>(null);
  const feeAmount = fee === null ? null : feeTyped(fee);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const writing = useRef(false);

  const run = async (what: () => Promise<unknown>, added: boolean) => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError("");
    try {
      await what();
      onChanged(added);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };

  const missing = missingFromStay(stay);
  const checkout = missing ? null : addDays(new Date(`${stay.startDate}T00:00:00`), stay.nights);
  const input = "mt-0.5 w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-base text-gray-900";
  const label = "text-xs font-semibold uppercase tracking-wide text-gray-400";

  return (
    <div className={`rounded-xl border bg-white px-3 py-3 shadow-sm ${alert.canFree ? "border-emerald-200" : alert.state === "done" ? "border-gray-200" : "border-rose-200"}`}>
      <p className="text-base font-bold text-gray-900">{alert.headline}</p>
      {alert.words && <p className="mt-0.5 whitespace-pre-line break-words text-sm text-gray-600">“{alert.words}”</p>}
      <p className="mt-1 text-sm text-gray-800">{alert.detail}</p>
      <p className="text-xs text-gray-400">{format(new Date(alert.receivedAt), "EEE, MMM d, h:mm a")}</p>

      {adding && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="col-span-2 block">
            <span className={label}>Room</span>
            <select
              value={stay.room}
              disabled={busy}
              onChange={(e) => setStay({ ...stay, room: e.target.value })}
              className={input}
            >
              <option value="">Which room?</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            {!alert.room && alert.listing && (
              <span className="text-xs text-gray-500">
                AirBnB calls it “{alert.listing}”. TiMag remembers your answer.
              </span>
            )}
          </label>
          <label className="block">
            <span className={label}>Check-in</span>
            <input
              type="date"
              value={stay.startDate}
              disabled={busy}
              onChange={(e) => setStay({ ...stay, startDate: e.target.value })}
              className={input}
            />
          </label>
          <label className="block">
            <span className={label}>Nights</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={stay.nights || ""}
              disabled={busy}
              onChange={(e) => setStay({ ...stay, nights: Math.floor(Number(e.target.value)) || 0 })}
              className={input}
            />
          </label>
          <label className="block">
            <span className={label}>Guest</span>
            <input
              type="text"
              value={stay.guest}
              disabled={busy}
              onChange={(e) => setStay({ ...stay, guest: e.target.value })}
              className={input}
            />
          </label>
          <label className="block">
            <span className={label}>How many</span>
            <select
              value={stay.guests}
              disabled={busy}
              onChange={(e) => setStay({ ...stay, guests: Number(e.target.value) })}
              className={input}
            >
              {[...new Set([1, 2, 3, 4, stay.guests])].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <p className="col-span-2 text-sm text-gray-600">
            {missing || `Checks out ${format(checkout as Date, "EEE, MMM d")}.`}
          </p>
        </div>
      )}

      {alert.hasFee && <p className="mt-1 text-sm font-semibold text-gray-800">{feeInWords(alert)}</p>}
      {fee !== null && (
        <label className="mt-2 block">
          <span className={label}>What AirBnB pays you for the cancellation</span>
          <span className="relative block">
            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-base text-gray-400">$</span>
            <input
              type="text"
              inputMode="decimal"
              value={fee}
              placeholder="0.00"
              disabled={busy}
              onChange={(e) => setFee(e.target.value)}
              className={`${input} pl-6`}
            />
          </span>
          <span className="text-xs text-gray-500">Type 0 if AirBnB pays nothing.</span>
        </label>
      )}

      {error && <p className="mt-1 text-sm font-semibold text-red-600">{error}</p>}

      {alert.canFree && (
        <div className="mt-2">
          <p className={label}>How many guests?</p>
          <div className="mt-1 grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                disabled={busy}
                aria-pressed={alert.guests === n}
                onClick={() => run(() => setAlertGuests(alert.id, n, token), true)}
                className={`rounded-lg border py-2 text-base font-semibold disabled:opacity-60 ${
                  alert.guests === n ? "border-emerald-600 bg-emerald-600 text-white" : "border-gray-300 bg-white text-gray-800"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-2 flex flex-col gap-2">
        {alert.canFree && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => freeAlertNight(alert.id, token), true)}
            className="w-full rounded-xl border border-gray-300 bg-white py-2.5 text-sm font-bold text-gray-700 disabled:opacity-60"
          >
            They only asked, free {alert.nights === 1 ? "the night" : "the nights"}
          </button>
        )}
        {alert.canAdd && (
          <button
            type="button"
            disabled={busy || (adding && !!missing)}
            onClick={() => (adding ? run(() => addAlertStay(alert.id, stay, token), true) : setAdding(true))}
            className="w-full rounded-xl bg-rose-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? "Saving…" : adding ? "Add to the calendar" : "It is booked, add it"}
          </button>
        )}
        {alert.canRemove && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => removeCancelledStay(alert.id, token), true)}
            className="w-full rounded-xl bg-rose-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? "Saving…" : "It is cancelled, take it off"}
          </button>
        )}
        {alert.hasFee && fee === null && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setFee(alert.fee ? alert.fee.toFixed(2) : "")}
            className="w-full rounded-xl border border-gray-300 bg-white py-2.5 text-sm font-bold text-gray-700 disabled:opacity-60"
          >
            {alert.fee ? "Change the fee" : "Add a fee"}
          </button>
        )}
        {fee !== null && (
          <button
            type="button"
            disabled={busy || feeAmount === null}
            onClick={() =>
              run(async () => {
                await setCancellationFee(alert.id, feeAmount ?? 0, token);
                setFee(null);
              }, true)
            }
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white disabled:opacity-60"
          >
            {busy ? "Saving…" : "Save the fee"}
          </button>
        )}
        {alert.canPutBack && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => putStayBack(alert.id, token), true)}
            className="w-full rounded-xl border border-gray-300 bg-white py-2.5 text-sm font-bold text-gray-700 disabled:opacity-60"
          >
            They are still coming, put the stay back
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => dismissAlert(alert.id, token), false)}
          className="w-full py-1 text-sm font-semibold text-gray-500 disabled:opacity-60"
        >
          {alert.canAdd
            ? "Not a booking"
            : alert.canFree
              ? "It is right, hide this"
              : alert.canRemove
                ? "Leave the stay on"
                : alert.state === "done"
                  ? "Hide this"
                  : "Done"}
        </button>
      </div>
    </div>
  );
};

export default AirbnbAlerts;
