import { useTiBookTheme } from "../../contexts/TiBookThemeContext";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";

// The amber line over the calendar for a guest with rooms held and not paid.
// One component for the stacked layout and Hero, which each had their own copy.
//
// "Pay" is its own button (host, 2026-12-29): the line always said "tap to
// review & pay", but what a tap opened was a list and a way to text the host.
const HeldPayBar = ({ count, onReview, onPay }: { count: number; onReview: () => void; onPay?: () => void }) => {
  const { theme } = useTiBookTheme();
  const { t } = useTiBookLang();
  return (
    <div className={`flex shrink-0 items-center justify-center gap-2 border-y px-4 py-1 ${theme.warmBorder} ${theme.warmFill}`}>
      {/* Bookings, not rooms — this counts held STAYS, and thirteen of them
          across a five-room house read as a house of thirteen. Same wording as
          the popup it opens. */}
      <button type="button" onClick={onReview} className={`min-w-0 py-1 text-left text-xs font-semibold ${theme.warmText2} ${theme.warmHover}`}>
        ⏳ {t(count === 1 ? "{n} booking held for you — tap to review & pay" : "{n} bookings held for you — tap to review & pay", { n: count })}
      </button>
      {onPay && (
        <button type="button" onClick={onPay} className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold text-white ${theme.btn} ${theme.btnHover}`}>
          {t("Pay")}
        </button>
      )}
    </div>
  );
};

export default HeldPayBar;
