import { useEffect, useRef, useState } from "react";
import { getToken } from "../../../../util/authSession";
import { fetchGuestCredit, setGuestCredit, GuestCredit } from "../../../../util/guestCredit";
import { DANGER_BUTTON } from "../../../shared/dangerButton";

// The guest's credit, in the booking window (host, 2026-12-05 — Alaa, $25 for
// being moved from King and Queen to Chill).
//
// The GUEST's, not this stay's: TiBook shows it to them beside what they owe.
// The host gives it, fixes it when it was typed wrong, and removes it once it
// has been used or was a mistake — the house is told nothing automatically
// about a payment, so the host is the one who knows it has been spent.
const money = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);

const GuestCreditBox = ({ guestId }: { guestId: string }) => {
  const [credit, setCredit] = useState<GuestCredit | null>(null);
  const [draft, setDraft] = useState<{ amount: string; note: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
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

  const write = (amount: number, note: string) => {
    const token = getToken();
    if (savingRef.current || !token) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    setGuestCredit(guestId, amount, note, token)
      .then((c) => {
        setCredit(c);
        setDraft(null);
        setConfirmRemove(false);
      })
      .catch((err) => setError(err?.response?.data?.error ?? "Could not save that. Try again."))
      .finally(() => {
        savingRef.current = false;
        setSaving(false);
      });
  };

  const save = () => {
    if (!draft) return;
    const amount = Number(draft.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter how many dollars.");
      return;
    }
    write(amount, draft.note);
  };

  const has = !!credit && credit.credit > 0;

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">
        Credit · the guest sees it in TiBook
      </p>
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
              {saving ? "Saving…" : "Save credit"}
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
        </div>
      ) : has ? (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2">
          <p className="text-sm font-bold text-emerald-700">{money(credit!.credit)} credit</p>
          {credit!.note && <p className="text-xs text-gray-600">{credit!.note}</p>}
          {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
          {confirmRemove ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className="text-xs text-gray-700">Remove it? (used, or a mistake)</span>
              <button
                type="button"
                onClick={() => write(0, "")}
                disabled={saving}
                className={`${DANGER_BUTTON} px-3 py-1 text-xs`}
              >
                {saving ? "Removing…" : "Remove"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemove(false)}
                disabled={saving}
                className="text-xs font-semibold text-gray-500"
              >
                Keep
              </button>
            </div>
          ) : (
            <div className="mt-1.5 flex gap-3">
              <button
                type="button"
                onClick={() => setDraft({ amount: String(credit!.credit), note: credit!.note })}
                className="text-xs font-semibold text-blue-600"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setConfirmRemove(true)}
                className="text-xs font-semibold text-rose-600"
              >
                Remove
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setDraft({ amount: "", note: "" })}
          className="w-full text-left text-sm px-3 py-2 rounded-md bg-gray-50 border border-dashed border-gray-200 text-blue-500 hover:bg-gray-100"
        >
          + Give credit
        </button>
      )}
    </div>
  );
};

export default GuestCreditBox;
