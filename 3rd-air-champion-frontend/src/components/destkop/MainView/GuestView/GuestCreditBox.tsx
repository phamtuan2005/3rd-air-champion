import { useEffect, useRef, useState } from "react";
import { getToken } from "../../../../util/authSession";
import { fetchGuestCredit, giveGuestCredit, GuestCredit } from "../../../../util/guestCredit";

// The guest's credit, in the booking window: what the house owes them, how
// much their stays already use, and a way to give more (host, 2026-12-05 —
// Alaa, $25 for being moved from King and Queen to Chill).
//
// Giving credit is all the host does. The server takes it off the guest's next
// stay at once — the held one, if there is one — and keeps what does not fit
// for the stay after. TiBook tells the guest. Nobody has to remember it.
const money = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);

const GuestCreditBox = ({ guestId, onChanged }: { guestId: string; onChanged?: () => void }) => {
  const [credit, setCredit] = useState<GuestCredit | null>(null);
  const [draft, setDraft] = useState<{ amount: string; note: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const savingRef = useRef(false);

  useEffect(() => {
    const token = getToken();
    if (!guestId || !token) return;
    let stale = false;
    fetchGuestCredit(guestId, token)
      .then((c) => !stale && setCredit(c))
      .catch(() => !stale && setCredit(null));
    return () => {
      stale = true;
    };
  }, [guestId]);

  const save = () => {
    const token = getToken();
    if (!draft || savingRef.current || !token) return;
    const amount = Number(draft.amount);
    if (!Number.isFinite(amount) || amount === 0) {
      setError("Enter how many dollars.");
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError("");
    giveGuestCredit(guestId, amount, draft.note, token)
      .then((c) => {
        setCredit(c);
        setDraft(null);
        // The credit may have just gone onto a stay on the calendar.
        onChanged?.();
      })
      .catch((err) => setError(err?.response?.data?.error ?? "Could not save that. Try again."))
      .finally(() => {
        savingRef.current = false;
        setSaving(false);
      });
  };

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">
        Credit · comes off their next stay
      </p>
      {credit && credit.granted > 0 && (
        <div className="mb-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2">
          <p className="text-sm font-bold text-emerald-700">
            {credit.left > 0 ? `${money(credit.left)} waiting for their next stay` : "All of it is on their stays"}
          </p>
          <p className="text-xs text-gray-600">
            Given {money(credit.granted)}
            {credit.used > 0 && <> · {money(credit.used)} taken off their stays</>}
            {credit.note && <> · {credit.note}</>}
          </p>
        </div>
      )}
      {draft ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex gap-2">
            <input
              type="number"
              inputMode="decimal"
              autoFocus
              value={draft.amount}
              onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
              placeholder="$"
              aria-label="Credit in dollars"
              className="w-24 rounded border px-2 py-1 text-[16px] sm:text-sm"
            />
            <input
              value={draft.note}
              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              maxLength={200}
              placeholder="Why — e.g. moved from King to Chill"
              aria-label="Why the guest gets this credit"
              className="min-w-0 flex-1 rounded border px-2 py-1 text-[16px] sm:text-sm"
            />
          </div>
          {error && <p className="text-xs text-red-500">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
            >
              {saving ? "Saving…" : "Give credit"}
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setError("");
              }}
              disabled={saving}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600"
            >
              Cancel
            </button>
          </div>
          <p className="text-[11px] text-gray-400">
            Added to what they already have. A minus amount takes some back.
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setDraft({ amount: "", note: credit?.note ?? "" })}
          className="w-full text-left text-sm px-3 py-2 rounded-md bg-gray-50 border border-dashed border-gray-200 text-blue-500 hover:bg-gray-100"
        >
          + Give credit
        </button>
      )}
    </div>
  );
};

export default GuestCreditBox;
