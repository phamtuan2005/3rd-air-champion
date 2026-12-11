import { useState } from "react";
import { format, parseISO } from "date-fns";
import { NightVacancy } from "../../../util/todaySummary";
import { Deal, dealKey, parseDealPrice, suggestDealPrice } from "../../../util/lastMinuteDeal";
import { clearDeal, setDeal } from "../../../util/lastMinuteDealOperations";
import { roomType } from "../../../util/types/roomType";

// The empty rooms under a summary line, each with its last-minute price: a
// "Set price" button where there is none, the price TiBook is showing where
// there is (host, 2026-12-11: sell empty rooms last minute, from the To Do).
//
// One room's price box open at a time, so a phone shows one small form rather
// than several.

interface Props {
  vacancy: NightVacancy[];
  todayKey: string;
  rooms: roomType[];
  deals: Map<string, Deal>;
  token?: string | null;
  onChange: (night: string, roomId: string, deal: Deal | null) => void;
}

const nightWord = (night: string, todayKey: string) =>
  night === todayKey ? "tonight" : format(parseISO(night), "EEE");

const LastMinuteDealRow = ({ vacancy, todayKey, rooms, deals, token, onChange }: Props) => {
  const [open, setOpen] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Only the host's own session can set a price; without a token there is
  // nothing to press.
  if (!token) return null;

  const start = (night: string, roomId: string) => {
    const room = rooms.find((r) => r.id === roomId);
    const current = deals.get(dealKey(roomId, night))?.price ?? suggestDealPrice(room?.price);
    setTyped(current == null ? "" : String(current));
    setError("");
    setOpen(dealKey(roomId, night));
  };

  const save = async (night: string, roomId: string) => {
    const price = parseDealPrice(typed);
    if (price == null) return setError("Whole dollars, $1 or more");
    setSaving(true);
    try {
      onChange(night, roomId, await setDeal(token, roomId, night, price));
      setOpen(null);
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (night: string, roomId: string) => {
    setSaving(true);
    try {
      await clearDeal(token, roomId, night);
      onChange(night, roomId, null);
    } catch {
      setError("Couldn't remove it. Try again.");
    } finally {
      setSaving(false);
    }
  };

  // Several nights on one line (tomorrow and the night after) name the night on
  // each room; tonight's line already says it.
  const many = vacancy.length > 1 || vacancy[0]?.nightKey !== todayKey;

  return (
    <div className="flex flex-col items-center gap-1 pb-1 pt-0.5">
      <div className="flex flex-wrap justify-center gap-1.5">
        {vacancy.flatMap(({ nightKey, rooms: empty }) =>
          empty.map((room) => {
            const key = dealKey(room.id, nightKey);
            const deal = deals.get(key);
            const label = many ? `${room.name} ${nightWord(nightKey, todayKey)}` : room.name;
            return deal ? (
              <span
                key={key}
                className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700"
              >
                <button type="button" onClick={() => start(nightKey, room.id)} disabled={saving}>
                  {label} · ${deal.price} deal
                </button>
                <button
                  type="button"
                  aria-label={`Remove the deal on ${label}`}
                  onClick={() => remove(nightKey, room.id)}
                  disabled={saving}
                  className="px-0.5 text-red-400"
                >
                  ✕
                </button>
              </span>
            ) : (
              <button
                key={key}
                type="button"
                onClick={() => start(nightKey, room.id)}
                className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                  open === key ? "border-gray-900 text-gray-900" : "border-gray-300 text-gray-600"
                }`}
              >
                {label} · Set price
              </button>
            );
          }),
        )}
      </div>
      {open &&
        (() => {
          const [roomId, night] = open.split("|");
          const name = rooms.find((r) => r.id === roomId)?.name ?? "Room";
          return (
            <form
              className="flex items-center gap-1.5 text-sm"
              onSubmit={(e) => {
                e.preventDefault();
                save(night, roomId);
              }}
            >
              <span className="text-gray-600">
                {name} {nightWord(night, todayKey)} $
              </span>
              <input
                autoFocus
                inputMode="numeric"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="w-16 rounded border border-gray-300 px-1.5 py-0.5 text-gray-900"
                aria-label={`Last-minute price for ${name}`}
              />
              <button type="submit" disabled={saving} className="rounded bg-gray-900 px-2 py-0.5 text-xs font-semibold text-white">
                {saving ? "Saving…" : "Show in TiBook"}
              </button>
              <button type="button" onClick={() => setOpen(null)} className="text-xs text-gray-500">
                Cancel
              </button>
            </form>
          );
        })()}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
};

export default LastMinuteDealRow;
