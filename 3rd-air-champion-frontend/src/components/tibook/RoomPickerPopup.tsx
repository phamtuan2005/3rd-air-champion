import { useTiBookLang } from "../../contexts/TiBookLanguageContext";
import { roomType } from "../../util/types/roomType";
import { useTiBookTheme, useRoomChip } from "../../contexts/TiBookThemeContext";
import RoomBadge from "../shared/RoomBadge";
import { holidayLabelForGuest, usHolidayOn } from "../../util/usHolidays";
import { nightKey, type NightQuote } from "../../util/nightStatus";

interface RoomPickerPopupProps {
  date: Date;
  rooms: roomType[]; // rooms actually available on this date (or across a range)
  onPick: (roomId: string) => void;
  onAny: () => void; // guest is flexible — let the host assign any available room
  onClose: () => void;
  title?: string; // override "Pick your room" (e.g. "Book another room")
  subtitle?: string; // override the date line (e.g. a range)
  // What a room costs this guest that night (util/nightStatus roomNightQuote),
  // shown beside it, in the deals' red when it is a deal; null hides it.
  priceOf?: (room: roomType) => NightQuote | null;
}

// Shown the moment a guest taps an open date: it discloses exactly which room(s)
// are free that night and lets them pick right away — especially valuable when
// only one is left.
const RoomPickerPopup = ({ date, rooms, onPick, onAny, onClose, title, subtitle, priceOf }: RoomPickerPopupProps) => {
  const { theme } = useTiBookTheme();
  const roomChip = useRoomChip();
  const { t, fmtDate } = useTiBookLang();
  const only = rooms.length === 1;
  const holiday = usHolidayOn(nightKey(date));

  return (
    <div className={`tibook-type fixed inset-0 z-[130] flex items-center justify-center ${theme.scrim} p-4`} onClick={onClose}>
      <div
        className={`w-full max-w-xs overflow-hidden rounded-2xl ${theme.surface} shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 pb-1 pt-3">
          <div className="min-w-0">
            <p className={`text-sm font-bold ${theme.textPrimary}`}>
              {title ?? (only ? t("Only 1 room left") : t("Pick your room"))}
            </p>
            <p className={`text-xs ${theme.surfaceMuted}`}>{subtitle ?? fmtDate(date, "EEEE, MMM d")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Close")}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xl leading-none ${theme.surfaceMuted2} ${theme.surfaceHover2}`}
          >
            &times;
          </button>
        </div>

        {/* Tapping a holiday says so before a room is chosen — the moment a
            night goes into the request is the cheapest time to notice it,
            and cancelling later is not (2026-10-05). Only for a single night:
            a range has its own subtitle, and Review Request checks every
            night in it anyway. */}
        {!subtitle && holiday && (
          <div className={`mx-4 mb-1 mt-1 rounded-xl border px-3 py-2 text-xs ${theme.cardAlert}`}>
            <p className={`font-bold ${theme.alertText}`}>{t("{holiday} — a US holiday", { holiday: holidayLabelForGuest(holiday) })}</p>
            <p className={`mt-0.5 ${theme.surfaceText3}`}>{t("Make sure you mean to stay this night before you add it.")}</p>
          </div>
        )}

        <div className="flex flex-col gap-1.5 px-4 pb-4 pt-1">
          {rooms.length === 0 && (
            <p className={`py-3 text-center text-xs ${theme.surfaceMuted2}`}>
              {t("No other room is free for these dates.")}
            </p>
          )}
          {rooms.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onPick(r.id)}
              className={`flex items-center justify-between gap-2 rounded-xl border ${theme.line} px-2.5 py-2 ${theme.chromeHover}`}
            >
              <RoomBadge room={r} rooms={rooms} override={roomChip(r)} className="text-sm" />
              <span className="flex shrink-0 items-center gap-2">
                {(() => {
                  const quote = priceOf?.(r);
                  if (quote == null) return null;
                  const price = quote.price;
                  return (
                    <span className={`text-sm font-extrabold ${quote.deal ? theme.dealText : theme.surfaceText}`}>
                      {price > 0 ? t("${rate}/night", { rate: price }) : t("Family — no charge")}
                    </span>
                  );
                })()}
                <span className={`text-xs font-bold ${theme.textPrimary}`}>{t("Select ›")}</span>
              </span>
            </button>
          ))}
          {/* Flexible guest — no preference; the host picks any free room. Only
              meaningful when there's more than one to choose from. */}
          {!only && (
            <button
              type="button"
              onClick={onAny}
              className={`flex items-center justify-between gap-2 rounded-xl border border-dashed ${theme.lineStrong} px-2.5 py-2 ${theme.chromeHover}`}
            >
              <span className={`text-sm font-semibold ${theme.surfaceText3}`}>{t("Any available room")}</span>
              <span className={`shrink-0 text-xs font-bold ${theme.textPrimary}`}>{t("Select ›")}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default RoomPickerPopup;
