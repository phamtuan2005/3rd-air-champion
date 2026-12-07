import { addDays, differenceInCalendarDays, format, startOfToday } from "date-fns";
import { useTiBookTheme, useRoomChip } from "../../contexts/TiBookThemeContext";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";
import { holidayLabelForGuest, usHolidayOn } from "../../util/usHolidays";

interface StayDetailPopupProps {
  roomName: string;
  roomColor?: string;
  roomCode?: string;
  checkIn: Date;
  checkOut: Date;
  nights: number;
  guests: number;
  address?: string;
  doorCode?: string;
  hostPhone?: string; // guests text this to ask about changes / add a room
  hostName?: string;
  onViewDetails: () => void;
  onBookAnother?: () => void; // self-serve: request another room for the same dates
  // Opens Your Bookings on this stay with "Change or cancel" already open.
  // Absent for a stay that cannot be changed there (a hold, one under way).
  onChangeOrCancel?: () => void;
  onClose: () => void;
}

// A light, in-place card the guest gets by tapping their stay on the calendar —
// answers "when / where / how do I get in" at a glance, with a link to the full
// booking. Door/room codes appear only when the stay is near or active.
const StayDetailPopup = ({
  roomName,
  roomColor,
  roomCode,
  checkIn,
  checkOut,
  nights,
  guests,
  address,
  doorCode,
  hostPhone,
  hostName,
  onViewDetails,
  onBookAnother,
  onChangeOrCancel,
  onClose,
}: StayDetailPopupProps) => {
  const { theme } = useTiBookTheme();
  const roomChip = useRoomChip();
  const hostFirstName = (hostName ?? "").split(" ")[0] || "the host";
  const { t, fmtDate } = useTiBookLang();
  // On screen in the guest's language; hostFirstName stays English because it
  // opens the text the host receives.
  const hostShown = (hostName ?? "").split(" ")[0] || t("the host");

  // Kept English: the host reads it.
  // One-tap text to the host, pre-filled with the stay so changes / "add a room"
  // reach them personally with context (their preferred way to handle it).
  const textHost = () => {
    if (!hostPhone) return;
    const body =
      `Hi ${hostFirstName}! About my stay — ${roomName}, ${format(checkIn, "MMM d")} → ${format(checkOut, "MMM d")}. ` +
      `I'd like to ask about `;
    window.location.href = `sms:${hostPhone}?&body=${encodeURIComponent(body)}`;
  };
  const today = startOfToday();
  const daysUntil = differenceInCalendarDays(checkIn, today);
  const isStaying = today >= checkIn && today < checkOut;
  const isPast = today >= checkOut;
  const countdown = isStaying
    ? t("Staying now")
    : daysUntil === 0
      ? t("Check-in today")
      : daysUntil > 0
        ? t(daysUntil === 1 ? "in {n} day" : "in {n} days", { n: daysUntil })
        : isPast
          ? t("Completed")
          : "";
  // Practical codes only when they're actually needed (during the stay or within
  // a few days of arrival) — no early clutter, mildly more secure.
  const showCodes = !isPast && daysUntil <= 3;
  // The holidays this stay covers, by NIGHT: the check-out day is not slept
  // through, so a stay ending on a holiday morning does not contain it. Dates
  // are formatted from the same local Date the calendar built them from, so the
  // yyyy-MM-dd key is the one the holiday table is keyed by.
  const stayHolidays = Array.from({ length: Math.max(nights, 0) }, (_, i) => addDays(checkIn, i)).flatMap((d) => {
    const h = usHolidayOn(format(d, "yyyy-MM-dd"));
    return h ? [{ date: d, label: holidayLabelForGuest(h) }] : [];
  });
  const mapsHref = address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.replace(/\n/g, ", "))}`
    : undefined;

  return (
    <div className={`tibook-type fixed inset-0 z-[130] flex items-center justify-center ${theme.scrim} p-4`} onClick={onClose}>
      <div
        className={`w-full max-w-xs overflow-hidden rounded-2xl ${theme.surface} shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — room + close */}
        <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
          <span className={`${roomChip({ name: roomName, color: roomColor })} rounded-lg px-2.5 py-1 text-sm font-bold text-black`}>
            {roomName}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Close")}
            className={`flex h-8 w-8 items-center justify-center rounded-lg text-xl leading-none ${theme.surfaceMuted2} ${theme.surfaceHover2}`}
          >
            &times;
          </button>
        </div>

        <div className="px-4 pb-4">
          {/* Dates + meta */}
          <p className={`text-base font-bold ${theme.surfaceStrong}`}>
            {fmtDate(checkIn, "EEE MMM d")} <span className={`${theme.dim}`}>→</span>{" "}
            {fmtDate(checkOut, "EEE MMM d")}
          </p>
          <p className={`mt-0.5 text-xs ${theme.surfaceMuted}`}>
            {t(nights === 1 ? "{n} night" : "{n} nights", { n: nights })} · {t(guests === 1 ? "{n} guest" : "{n} guests", { n: guests })}
            {countdown && (
              <>
                {" · "}
                <span className={`font-semibold ${isStaying || daysUntil === 0 ? theme.textPrimary : `${theme.surfaceText3}`}`}>
                  {countdown}
                </span>
              </>
            )}
          </p>

          {/* A holiday inside the stay, so a guest sees at a glance that their
              dates include one — it can change who else is around the house. */}
          {stayHolidays.length > 0 && (
            <ul className={`mt-2 space-y-0.5 text-xs font-semibold ${theme.alertText}`}>
              {stayHolidays.map(({ date, label }) => (
                <li key={label + date.getTime()}>
                  • {fmtDate(date, "EEE MMM d")} – {label}
                </li>
              ))}
            </ul>
          )}

          {/* Codes — only near/active */}
          {showCodes && (doorCode || roomCode) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {doorCode && (
                <div className={`flex items-center gap-1.5 rounded-xl border ${theme.tagBorder} ${theme.tagBg} px-2.5 py-1.5`}>
                  <span className="text-sm">🔑</span>
                  <span className={`text-[10px] font-semibold uppercase tracking-wide ${theme.surfaceMuted}`}>{t("Door")}</span>
                  <span className={`text-sm font-bold tracking-widest ${theme.surfaceStrong}`}>{doorCode}</span>
                </div>
              )}
              {roomCode && (
                <div className={`flex items-center gap-1.5 rounded-xl border ${theme.tagBorder} ${theme.tagBg} px-2.5 py-1.5`}>
                  <span className={`text-[10px] font-semibold uppercase tracking-wide ${theme.surfaceMuted}`}>{t("Room")}</span>
                  <span className={`text-sm font-bold tracking-widest ${theme.surfaceStrong}`}>{roomCode}</span>
                </div>
              )}
            </div>
          )}

          {/* Address → directions */}
          {address && (
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`mt-3 flex items-center gap-2 rounded-xl border ${theme.line} px-3 py-2 ${theme.chromeHover}`}
            >
              <span className="text-base">📍</span>
              <span className={`min-w-0 flex-1 truncate text-xs ${theme.surfaceText2}`}>
                {address.replace(/\n/g, ", ")}
              </span>
              <span className={`${theme.dim}`}>›</span>
            </a>
          )}

          {/* Full details — only when the stay still lives in "Your Bookings"
              (upcoming/active). A completed stay has no row there, so no button. */}
          {!isPast ? (
            <button
              type="button"
              onClick={onViewDetails}
              className={`mt-3 w-full rounded-lg ${theme.btn} py-2.5 text-sm font-bold text-white`}
            >
              {t("View full details")}
            </button>
          ) : (
            <p className={`mt-3 text-center text-[11px] ${theme.surfaceMuted2}`}>
              {t("This stay is complete — thank you for staying with us. 🏠")}
            </p>
          )}

          {/* Self-serve: request another room for these same dates (e.g. a room
              for parents joining the trip). */}
          {!isPast && onBookAnother && (
            <button
              type="button"
              onClick={onBookAnother}
              className={`mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border ${theme.tagBorder} py-2 text-sm font-semibold ${theme.textPrimary} ${theme.chromeHover}`}
            >
              ➕ {t("Book another room for these dates")}
            </button>
          )}

          {/* Change or cancel, from the stay the guest tapped (host,
              2026-12-07). It lived only in Your Bookings, two taps and a
              scroll away from the stay a guest is looking at when their plans
              change. Same panel, same refund sum: this opens it there. Not
              once the stay has begun — Your Bookings offers it only before. */}
          {onChangeOrCancel && !isPast && !isStaying && (
            <button
              type="button"
              onClick={onChangeOrCancel}
              className={`mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border ${theme.tagBorder} py-2 text-sm font-semibold ${theme.textPrimary} ${theme.chromeHover}`}
            >
              🗓️ {t("Change or cancel this stay")}
            </button>
          )}

          {/* Reach the host directly — any change, personally handled. */}
          {hostPhone && (
            <button
              type="button"
              onClick={textHost}
              className={`mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border ${theme.line} py-2 text-sm font-semibold ${theme.surfaceText3} ${theme.chromeHover}`}
            >
              💬 {t("Text {host} about this stay", { host: hostShown })}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default StayDetailPopup;
