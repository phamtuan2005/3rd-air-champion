import { addDays, format, parseISO } from "date-fns";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";
import { nightlyRate } from "../../util/airbnbPrice";
import { Deal, dealPercentOff, houseTodayKey, isLastMinuteNight } from "../../util/lastMinuteDeal";
import type { roomType } from "../../util/types/roomType";
import { useRoomChip } from "../../contexts/TiBookThemeContext";
import { usualNightly } from "../../util/loyaltyDiscount";

// The house's last-minute deals, said out loud near the top of TiBook. The host
// set $55 deals on Chill and "it doesn't cause any change in TiBook" — the only
// place a deal showed was a tag on the classic layout's room card, which the
// Hero layout and the compact pills never drew. He asked for "at least
// something like 'Last minute deals for Chill for only tomorrow'", and that it
// "should display for all guests … including the returning guest, if their
// room rate is larger than the deal price" (2026-12-16). So a stranger sees
// every deal, and a returning guest every deal under what they would pay for
// that room — their agreed rate, less any loyalty discount.
//
// One line per room and price — "Chill · tomorrow & Fri only · $55/night".
// Tapping it shows that room alone in the calendar, where the nights are.

interface LastMinuteDealsStripProps {
  deals: Deal[];
  rooms: roomType[];
  // This guest's agreed rate per room, when they have one.
  myRates?: Map<string, number>;
  loyaltyPerNight?: number;
  onPickRoom: (roomId: string) => void;
  // Hero's size: the host asked for the banner "bigger" (2026-12-16), looking
  // at Hero. Classic keeps the slim strip unless asked (one layout per visual
  // request — the host's rule).
  large?: boolean;
}

export interface DealLine {
  room: roomType;
  price: number;
  /** What this guest saves, when it is enough to say (dealPercentOff). */
  percentOff: number | null;
  nights: string[]; // yyyy-MM-dd, soonest first
}

/**
 * Deals still to come, one line per room and price, soonest first. `rateOf`
 * is what this guest pays for a room (null for a guest with no rate); a deal
 * that is not under it is no deal to them and is left out.
 */
export const dealLines = (
  deals: Deal[],
  rooms: roomType[],
  todayKey: string,
  rateOf: (roomId: string) => number | null = () => null,
): DealLine[] => {
  const lines = new Map<string, DealLine>();
  for (const d of deals) {
    // Last-minute only: a price the host set further out is that night's
    // price on the calendar, not news for the strip (util/lastMinuteDeal).
    if (!isLastMinuteNight(d.night, todayKey)) continue;
    const room = rooms.find((r) => r.id === d.room);
    if (!room) continue;
    const rate = rateOf(d.room);
    if (rate != null && rate <= d.price) continue;
    // A stranger: a set price at or above the room's rate that night is no deal.
    if (rate == null && d.price >= nightlyRate(room, d.night)) continue;
    const key = `${d.room}|${d.price}`;
    const line = lines.get(key) ?? { room, price: d.price, percentOff: dealPercentOff(d.price, rate ?? nightlyRate(room, d.night)), nights: [] };
    line.nights.push(d.night);
    lines.set(key, line);
  }
  return [...lines.values()]
    .map((l) => ({ ...l, nights: [...new Set(l.nights)].sort() }))
    .sort((a, b) => a.nights[0].localeCompare(b.nights[0]) || a.room.name.localeCompare(b.room.name));
};

const LastMinuteDealsStrip = ({ deals, rooms, myRates, loyaltyPerNight, onPickRoom, large = false }: LastMinuteDealsStripProps) => {
  const { t, fmtDate } = useTiBookLang();
  const roomChip = useRoomChip();
  const today = houseTodayKey();
  const tomorrow = format(addDays(parseISO(today), 1), "yyyy-MM-dd");
  const rateOf = (roomId: string) => {
    const mine = myRates?.get(roomId);
    if (mine == null) return null;
    return usualNightly(mine, loyaltyPerNight);
  };
  const lines = dealLines(deals, rooms, today, rateOf);
  if (lines.length === 0) return null;

  const nightWord = (night: string) =>
    night === today ? t("tonight") : night === tomorrow ? t("tomorrow") : fmtDate(parseISO(night), "EEE");

  if (large) {
    return (
      <div className="shrink-0 border-y-2 border-rose-300 bg-gradient-to-r from-rose-50 via-orange-50 to-rose-50 px-3 py-3">
        <p className="mb-2 text-lg font-extrabold uppercase tracking-wide text-rose-700">🔥 {t("Last-minute deals")}</p>
        <div className="flex flex-col gap-2">
          {lines.map((l) => (
            <button
              key={`${l.room.id}|${l.price}`}
              type="button"
              onClick={() => onPickRoom(l.room.id)}
              className="flex items-center gap-3 rounded-2xl border-2 border-rose-300 bg-white px-4 py-3 text-left shadow-md active:scale-[0.98]"
            >
              <span className={`shrink-0 rounded-lg px-3 py-1.5 text-lg font-bold text-white ${roomChip(l.room)}`}>{l.room.name}</span>
              <span className="min-w-0 flex-1 text-lg font-bold leading-snug text-rose-700">
                {t("{days} only", { days: l.nights.map(nightWord).join(" & ") })}
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                {l.percentOff != null && (
                  <span className="whitespace-nowrap rounded-full bg-rose-600 px-2.5 py-0.5 text-base font-extrabold text-white">
                    {t("{n}% off", { n: l.percentOff })}
                  </span>
                )}
                <span className="text-3xl font-extrabold tracking-tight text-rose-600">{t("${rate}/night", { rate: l.price })}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-rose-200 bg-rose-50 px-3 py-1.5">
      <span className="text-xs font-extrabold uppercase tracking-wide text-rose-700">🔥 {t("Last-minute deals")}</span>
      {lines.map((l) => (
        <button
          key={`${l.room.id}|${l.price}`}
          type="button"
          onClick={() => onPickRoom(l.room.id)}
          className="flex items-center gap-1.5 rounded-full border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 shadow-sm active:scale-95"
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${roomChip(l.room)}`} aria-hidden />
          <span>
            {l.room.name} · {t("{days} only", { days: l.nights.map(nightWord).join(" & ") })} ·{" "}
            <span className="font-extrabold">{t("${rate}/night", { rate: l.price })}</span>
          </span>
          {l.percentOff != null && (
            <span className="whitespace-nowrap rounded-full bg-rose-600 px-1.5 py-0.5 font-extrabold leading-none text-white">
              {t("{n}% off", { n: l.percentOff })}
            </span>
          )}
        </button>
      ))}
    </div>
  );
};

export default LastMinuteDealsStrip;
