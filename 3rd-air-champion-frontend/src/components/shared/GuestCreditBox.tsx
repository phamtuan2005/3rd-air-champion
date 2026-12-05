import { useEffect, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { getToken } from "../../util/authSession";
import {
  changeGuestCredit,
  CreditEntry,
  fetchGuestCredits,
  giveGuestCredit,
  GuestCredits,
  removeGuestCredit,
} from "../../util/guestCredit";
import { DANGER_BUTTON } from "./dangerButton";

// A guest's credits, in the guest editor (host, 2026-12-05 — Alaa, $25 for
// being moved from King and Queen to Chill). It started in the booking window;
// the host did not want a guest's credit entered on a form about one booking,
// so it sits with the guest's name, phone and rates.
//
// Every credit is kept, used or not, and each can be edited, marked used or
// not used, or removed (entered by mistake). Nothing marks one used by itself:
// the house is told nothing automatically about a payment, so the host is the
// one who knows a credit has been spent. TiBook shows the guest the total of
// those not yet used.
const money = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);
const day = (key: string) => (key ? format(parseISO(key), "MMM d, yyyy") : "");

type Draft = { creditId: string | null; amount: string; note: string };

const GuestCreditBox = ({ guestId }: { guestId: string }) => {
  const [data, setData] = useState<GuestCredits | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const savingRef = useRef(false);

  useEffect(() => {
    const token = getToken();
    if (!guestId || !token) return;
    let stale = false;
    fetchGuestCredits(guestId, token)
      .then((d) => !stale && setData(d))
      .catch(() => !stale && setError("Could not load this guest's credits."));
    return () => {
      stale = true;
    };
  }, [guestId]);

  // One write at a time, whichever button started it.
  const run = (write: (token: string) => Promise<GuestCredits>) => {
    const token = getToken();
    if (savingRef.current || !token) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    write(token)
      .then((d) => {
        setData(d);
        setDraft(null);
        setConfirmRemove(null);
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
    run((token) =>
      draft.creditId
        ? changeGuestCredit(guestId, draft.creditId, { amount, note: draft.note }, token)
        : giveGuestCredit(guestId, amount, draft.note, token),
    );
  };

  const form = (
    <div className="flex flex-col gap-1.5 rounded-md border border-gray-200 bg-white px-2.5 py-2">
      <div className="flex gap-2">
        <input
          type="number"
          inputMode="decimal"
          autoFocus
          value={draft?.amount ?? ""}
          onChange={(e) => draft && setDraft({ ...draft, amount: e.target.value })}
          placeholder="$"
          aria-label="Credit in dollars"
          className="w-24 rounded border px-2 py-1 text-[16px] sm:text-sm"
        />
        <input
          value={draft?.note ?? ""}
          onChange={(e) => draft && setDraft({ ...draft, note: e.target.value })}
          maxLength={200}
          placeholder="Why — e.g. Relocation credit"
          aria-label="Why the guest gets this credit"
          className="min-w-0 flex-1 rounded border px-2 py-1 text-[16px] sm:text-sm"
        />
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
        >
          {saving ? "Saving…" : draft?.creditId ? "Save" : "Give credit"}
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
  );

  const row = (c: CreditEntry) =>
    draft?.creditId === c.id ? (
      <li key={c.id}>{form}</li>
    ) : (
      <li key={c.id} className={`px-2.5 py-2 ${c.used ? "bg-gray-50" : ""}`}>
        <div className="flex items-baseline justify-between gap-2">
          <span className={`text-sm font-bold ${c.used ? "text-gray-400 line-through" : "text-emerald-700"}`}>
            {money(c.amount)}
          </span>
          {/* The status is the switch: tap to mark used, tap again to undo a
              mistaken "used". Colour AND words, so it reads without colour. */}
          <button
            type="button"
            onClick={() => run((token) => changeGuestCredit(guestId, c.id, { used: !c.used }, token))}
            disabled={saving}
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              c.used ? "bg-gray-200 text-gray-600" : "bg-emerald-100 text-emerald-800"
            }`}
            title={c.used ? "Tap to mark it not used" : "Tap to mark it used"}
          >
            {c.used ? `Used${c.usedOn ? ` · ${day(c.usedOn)}` : ""}` : "Not used"}
          </button>
        </div>
        <p className="text-xs text-gray-600">
          {c.note || "No reason given"}
          {c.givenOn && <span className="text-gray-400"> · given {day(c.givenOn)}</span>}
        </p>
        {confirmRemove === c.id ? (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-700">Remove this credit? (entered by mistake)</span>
            <button
              type="button"
              onClick={() => run((token) => removeGuestCredit(guestId, c.id, token))}
              disabled={saving}
              className={`${DANGER_BUTTON} px-3 py-1 text-xs`}
            >
              {saving ? "Removing…" : "Remove"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemove(null)}
              disabled={saving}
              className="text-xs font-semibold text-gray-500"
            >
              Keep
            </button>
          </div>
        ) : (
          <div className="mt-1 flex gap-3">
            <button
              type="button"
              onClick={() => {
                setError("");
                setDraft({ creditId: c.id, amount: String(c.amount), note: c.note });
              }}
              className="text-xs font-semibold text-blue-600"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemove(c.id)}
              className="text-xs font-semibold text-rose-600"
            >
              Remove
            </button>
          </div>
        )}
      </li>
    );

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Credits</p>
        {/* What the guest sees in TiBook, said here so the host knows. */}
        {data && data.unused > 0 && (
          <p className="text-xs font-bold text-emerald-700">{money(data.unused)} not used · shown in TiBook</p>
        )}
      </div>
      {data && data.credits.length > 0 && (
        <ul className="mb-1.5 divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200">
          {data.credits.map(row)}
        </ul>
      )}
      {error && <p className="mb-1 text-xs text-red-500">{error}</p>}
      {draft && draft.creditId === null ? (
        form
      ) : (
        <button
          type="button"
          onClick={() => {
            setError("");
            setDraft({ creditId: null, amount: "", note: "" });
          }}
          className="w-full text-left text-sm px-3 py-2 rounded-md bg-gray-50 border border-dashed border-gray-200 text-blue-500 hover:bg-gray-100"
        >
          + Give credit
        </button>
      )}
    </div>
  );
};

export default GuestCreditBox;
