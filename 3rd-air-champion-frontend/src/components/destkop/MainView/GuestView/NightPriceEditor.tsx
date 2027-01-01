import { useEffect, useState } from "react";
import { roomType } from "../../../../util/types/roomType";
import { Deal, dealKey, houseTodayKey, parseDealPrice } from "../../../../util/lastMinuteDeal";
import { clearDeal, setDeal } from "../../../../util/lastMinuteDealOperations";
import { emptyNightPrice } from "../../../../util/calendarNightPrice";
import { nightlyRate } from "../../../../util/airbnbPrice";

// The price of one free room on the day the host tapped, and a box to change it
// (host, 2026-12-31: "when click on a day, if the room is still available, we
// should be able to set the price for it"). Any price, higher or lower than the
// room's own rate that night; "Back to usual" takes it off. TiBook, TT and the
// booking then charge it (util/nightPrice). It is kept with the last-minute
// deals it grew from (backend route/lastMinuteDealRoute), so the To Do and the
// calendar show the same figure.

interface Props {
  room: roomType;
  night: string; // yyyy-MM-dd
  token: string;
  deals: Map<string, Deal>;
  onChange: (roomId: string, night: string, deal: Deal | null) => void;
}

const NightPriceEditor = ({ room, night, token, deals, onChange }: Props) => {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Another room or day picked: start closed.
  useEffect(() => {
    setOpen(false);
    setError("");
  }, [room.id, night]);

  const today = houseTodayKey();
  const shown = emptyNightPrice(room, night, today, deals);
  // A past night is not for sale, and its price is history.
  if (night < today) return null;
  const set = deals.get(dealKey(room.id, night));
  const usual = nightlyRate(room, night);

  const start = () => {
    setTyped(shown == null ? "" : String(shown));
    setError("");
    setOpen(true);
  };

  const save = async () => {
    const price = parseDealPrice(typed);
    if (price == null) return setError("Whole dollars, $1 or more");
    setSaving(true);
    try {
      onChange(room.id, night, await setDeal(token, room.id, night, price));
      setOpen(false);
    } catch (e: any) {
      setError(e?.response?.data?.error ?? "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const backToUsual = async () => {
    setSaving(true);
    try {
      await clearDeal(token, room.id, night);
      onChange(room.id, night, null);
      setOpen(false);
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!open)
    return (
      <button
        type="button"
        onClick={start}
        title={set ? `You set this night's price. Usually $${usual}.` : "TiBook's price for this room tonight. Tap to change it."}
        className={`flex h-[32px] items-center gap-1 rounded-full px-3 text-sm font-bold shadow-md ${
          set ? "bg-amber-500 text-white hover:bg-amber-600" : "bg-white text-gray-800 ring-1 ring-gray-300 hover:bg-gray-50"
        }`}
      >
        {shown == null ? "Set price" : `$${shown}`}
        {set && <span className="text-xs font-semibold opacity-90">set</span>}
      </button>
    );

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-sm font-semibold text-gray-700">$</span>
      <input
        type="text"
        inputMode="numeric"
        autoFocus
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") setOpen(false);
        }}
        aria-label={`${room.name} price for the night`}
        className="w-16 rounded-md border border-gray-300 px-2 py-1 text-sm"
      />
      <button
        type="button"
        disabled={saving}
        onClick={save}
        className="rounded-md bg-gray-800 px-3 py-1 text-sm font-semibold text-white hover:bg-gray-900 disabled:opacity-50"
      >
        {saving ? "…" : "Save"}
      </button>
      {set && (
        <button
          type="button"
          disabled={saving}
          onClick={backToUsual}
          className="rounded-md px-2 py-1 text-sm font-semibold text-gray-700 ring-1 ring-gray-300 hover:bg-gray-50 disabled:opacity-50"
        >
          Back to usual (${usual})
        </button>
      )}
      <button type="button" onClick={() => setOpen(false)} className="px-1 text-sm text-gray-500 hover:text-gray-700">
        Cancel
      </button>
      {error && <span className="w-full text-xs text-red-600">{error}</span>}
    </div>
  );
};

export default NightPriceEditor;
