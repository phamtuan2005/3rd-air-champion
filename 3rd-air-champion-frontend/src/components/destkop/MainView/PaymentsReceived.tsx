import { useRef, useState } from "react";
import { addDays, format } from "date-fns";
import {
  PaymentKnownStay,
  PaymentsWaiting,
  ReceivedPayment,
  confirmPayment,
  dismissPayment,
  dollars,
  keepAsPart,
  leftToPay,
} from "../../../util/paymentOperations";

// Money that arrived, each payment with the guest and stays TiMag thinks it is
// for (host, 2026-12-20). One tap marks the stays paid and the phone texts the
// guest their final confirmation. It asks first because a paid stay also gets
// its door-code reminder, and a wrong match would send that to a stranger.

const WHY: Record<string, string> = {
  remembered: "They paid for this guest before.",
  request: "The name and the total match their request.",
  "first-name": "Only one name matches. Check it is them.",
  partly: "Only part of the name matches. Check it is them.",
  amount: "A different name, but the amount matches. Check it is them.",
};

interface Props {
  data: PaymentsWaiting;
  token: string;
  senderName?: string;
  /** Something changed: read the list and the calendar again. */
  onChanged: (paid: boolean) => void;
  /** Opens Requests, where a request is answered. */
  onOpenRequests?: () => void;
}

const PaymentsReceived = ({ data, token, senderName, onChanged, onOpenRequests }: Props) => (
  <div className="mb-3 flex flex-col gap-2">
    {data.payments.map((p) =>
      p.deposit ? (
        <DepositCard key={p.id} payment={p} token={token} onChanged={onChanged} />
      ) : (
        <PaymentCard key={p.id} payment={p} guests={data.guests} token={token} senderName={senderName} onChanged={onChanged} onOpenRequests={onOpenRequests} />
      ),
    )}
  </div>
);

// Airbnb's payout, heard from the bank's app (host, 2026-12-24). It asks for no
// guest: picking one would mark a stay paid that nobody paid for.
const DepositCard = ({ payment, token, onChanged }: { payment: ReceivedPayment; token: string; onChanged: Props["onChanged"] }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clear = async () => {
    setBusy(true);
    setError("");
    try {
      await dismissPayment(payment.id, token);
      onChanged(false);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="rounded-xl border border-gray-200 bg-white px-3 py-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-base font-bold text-gray-900">{payment.payer}</p>
          <p className="text-sm text-gray-600">It is in your bank. No guest to match.</p>
          <p className="text-xs text-gray-400">{format(new Date(payment.receivedAt), "EEE, MMM d, h:mm a")}</p>
        </div>
        <p className="shrink-0 text-lg font-bold tabular-nums text-emerald-700">{dollars(payment.amount)}</p>
      </div>
      {error && <p className="mt-1 text-sm font-semibold text-red-600">{error}</p>}
      <button type="button" disabled={busy} onClick={clear} className="mt-2 w-full rounded-xl border border-gray-300 bg-white py-2.5 text-sm font-bold text-gray-700 disabled:opacity-60">
        Got it
      </button>
    </div>
  );
};

// What the money may be for when it is not a stay on hold (host, 2026-12-24:
// Rostam paid for his request, and TiMag only asked who he was).
const KnownStays = ({ known, onOpenRequests }: { known: PaymentKnownStay[]; onOpenRequests?: () => void }) => {
  const asked = known.some((k) => k.kind === "request");
  return (
    <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-gray-800">
      <p className="font-semibold">{asked ? "It may be for this request:" : "It may be for a stay already marked paid:"}</p>
      {known.map((k) => {
        const from = new Date(`${k.start}T00:00:00`);
        return (
          <p key={`${k.kind}|${k.room}|${k.start}|${k.name}`} className="mt-1 flex justify-between gap-2">
            <span className="min-w-0">
              {k.name}: <b>{k.room}</b> · {format(from, "MMM d")} to {format(addDays(from, k.nights), "MMM d")}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{dollars(k.total)}</span>
          </p>
        );
      })}
      {asked && (
        <>
          <p className="mt-1">Accept the request, and this payment finds the stay.</p>
          {onOpenRequests && (
            <button type="button" onClick={onOpenRequests} className="mt-2 w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-white">
              Open requests
            </button>
          )}
        </>
      )}
    </div>
  );
};

const PaymentCard = ({
  payment,
  guests,
  token,
  senderName,
  onChanged,
  onOpenRequests,
}: { payment: ReceivedPayment; guests: PaymentsWaiting["guests"] } & Omit<Props, "data">) => {
  const s = payment.suggestion;
  // null until the host changes something, so a fresher suggestion still shows.
  const [picked, setPicked] = useState<{ guestId: string; stayIds: string[] } | null>(null);
  const [textGuest, setTextGuest] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const writing = useRef(false);

  const guestId = picked?.guestId ?? s?.guestId ?? "";
  const guest = guests.find((g) => g.id === guestId);
  const stayIds = (picked?.stayIds ?? s?.stayIds ?? []).filter((id) => guest?.stays.some((x) => x.id === id));
  const left = guest && stayIds.length > 0 ? leftToPay(payment, guest, stayIds) : null;
  const known = payment.known ?? [];
  // Money for a stay the host has already marked paid IS a guest's payment.
  const alreadyPaid = !guestId && (!!payment.marked || (known.length > 0 && known.every((k) => k.kind === "paid")));
  const willText = textGuest && !!guest?.hasPhone;

  const run = async (what: () => Promise<unknown>, paid: boolean) => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError("");
    try {
      await what();
      onChanged(paid);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-emerald-200 bg-white px-3 py-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-base font-bold text-gray-900">{payment.payer || "Payment received"}</p>
          {payment.note && <p className="text-sm text-gray-600">“{payment.note}”</p>}
          {payment.text && <p className="text-sm text-gray-600">{payment.text}</p>}
          <p className="text-xs text-gray-400">{format(new Date(payment.receivedAt), "EEE, MMM d, h:mm a")}</p>
        </div>
        <p className="shrink-0 text-lg font-bold tabular-nums text-emerald-700">{dollars(payment.amount)}</p>
      </div>

      {payment.marked && !picked && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-gray-800">
          You already marked {payment.marked}'s payment received. If this is that money, clear it.
        </p>
      )}

      {/* Host, 2026-12-27: "why you keep asking me to confirm such a trivial
          thing". Whatever still waits says why. `marked` says it above. */}
      {payment.waits && !payment.marked && !picked && (
        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-gray-800">
          <b>Why it waits for you:</b> {payment.waits}
        </p>
      )}

      {known.length > 0 && !picked && <KnownStays known={known} onOpenRequests={onOpenRequests} />}

      {guests.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">No guest has a stay on hold.</p>
      ) : (
        <>
          <label className="mt-2 block">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">From guest</span>
            <select
              value={guestId}
              disabled={busy}
              onChange={(e) => {
                const g = guests.find((x) => x.id === e.target.value);
                setPicked({ guestId: e.target.value, stayIds: g?.stays.length === 1 ? [g.stays[0].id] : [] });
              }}
              className="mt-0.5 w-full rounded-lg border border-gray-300 bg-white px-2 py-2 text-base text-gray-900"
            >
              <option value="">Who is it from?</option>
              {[...guests]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
            </select>
          </label>
          {!picked && s && WHY[s.why] && <p className={`mt-1 text-sm font-semibold ${s.why === "request" ? "text-emerald-700" : "text-amber-700"}`}>{WHY[s.why]}</p>}

          {guest && (
            <div className="mt-2 flex flex-col gap-1">
              {guest.stays.map((x) => {
                const from = new Date(`${x.start}T00:00:00`);
                return (
                  <label key={x.id} className="flex items-center gap-2 rounded-lg bg-gray-50 px-2 py-2 text-sm text-gray-800">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-emerald-600"
                      disabled={busy}
                      checked={stayIds.includes(x.id)}
                      onChange={() =>
                        setPicked({
                          guestId: guest.id,
                          stayIds: stayIds.includes(x.id) ? stayIds.filter((i) => i !== x.id) : [...stayIds, x.id],
                        })
                      }
                    />
                    <span className="min-w-0 flex-1">
                      <b>{x.room}</b> · {format(from, "MMM d")} to {format(addDays(from, x.nights), "MMM d")}
                      {x.paid && <span className="text-gray-500"> · marked paid</span>}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{dollars(x.owed)}</span>
                  </label>
                );
              })}
              {guest.partPaid > 0 && <p className="text-sm text-gray-600">Paid earlier: {dollars(guest.partPaid)}</p>}
              {left !== null && (
                <p className={`text-sm font-semibold ${left === 0 ? "text-emerald-700" : "text-amber-700"}`}>
                  {left === 0 ? "Paid in full" : left > 0 ? `${dollars(left)} still to pay` : `${dollars(-left)} more than they owe`}
                </p>
              )}
              <label className="flex items-center gap-2 py-1 text-sm text-gray-700">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-emerald-600"
                  disabled={busy || !guest.hasPhone}
                  checked={willText}
                  onChange={() => setTextGuest((v) => !v)}
                />
                {guest.hasPhone ? "Text the guest their final confirmation" : "No phone number to text"}
              </label>
            </div>
          )}
        </>
      )}

      {error && <p className="mt-1 text-sm font-semibold text-red-600">{error}</p>}

      <div className="mt-2 flex flex-col gap-2">
        {guest && left !== null && left > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => keepAsPart(payment.id, guest.id, token), false)}
            className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-white disabled:opacity-60"
          >
            Keep as part payment, stay on hold
          </button>
        )}
        {guest && stayIds.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(() => confirmPayment(payment.id, { guestId: guest.id, stayIds, textGuest: willText, sender: senderName }, token), true)
            }
            className={`w-full rounded-xl py-2.5 text-sm font-bold disabled:opacity-60 ${
              left !== null && left > 0 ? "border border-gray-300 bg-white text-gray-700" : "bg-emerald-600 text-white"
            }`}
          >
            {busy ? "Saving…" : `${left !== null && left > 0 ? "Confirm anyway" : "Confirm"}${willText ? " and text the guest" : " as paid"}`}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => dismissPayment(payment.id, token), false)}
          className="w-full py-1 text-sm font-semibold text-gray-500 disabled:opacity-60"
        >
          {alreadyPaid ? "Already marked paid, clear this" : "Not a guest's payment"}
        </button>
      </div>
    </div>
  );
};

export default PaymentsReceived;
