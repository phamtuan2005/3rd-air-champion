import { useState } from "react";
import { useTiBookTheme } from "../../contexts/TiBookThemeContext";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";
import { creditAmountText, creditToShow } from "../../util/guestCreditDisplay";

/*
 * The guest's credit, in gold, pinned under the nav on every screen of TiBook.
 *
 * Credit was already told to the guest — in My Bookings, in the booking form,
 * and taken off the total in the holds popup — but only once they had gone
 * looking. The host wanted a guest who is owed money to see it the moment
 * they open TiBook and for as long as they are on it (host, 2026-12-11).
 *
 * It rides inside the sticky nav (both layouts), not in the page: the page
 * scrolls the banner and the rooms away, and a credit that scrolls off is a
 * credit the guest forgets they have. Its own full-width row rather than a pill
 * IN the nav because the nav is already full on a phone — see the notes in
 * NavBarDesktop and HeroShell about pills pushing the house name off the end.
 *
 * Nothing at all for a guest with no credit. A "$0 credit" strip would be a
 * gold bar announcing nothing, on every screen.
 *
 * Every line here is one TiBook already says elsewhere, so it is translated in
 * every language TiBook speaks without a new string to keep in step.
 */
interface GuestCreditRibbonProps {
  amount: number;
  // Why, in the host's words ("Moved from King to Chill"). English, as the
  // host typed it — the loyalty banner prints it the same way.
  note?: string;
}

const GuestCreditRibbon = ({ amount, note = "" }: GuestCreditRibbonProps) => {
  const { theme } = useTiBookTheme();
  const { t } = useTiBookLang();
  const [open, setOpen] = useState(false);
  const credit = creditToShow(amount);
  if (credit === 0) return null;
  const figure = creditAmountText(credit);
  const reason = note.trim();

  return (
    <button
      type="button"
      onClick={() => setOpen((o) => !o)}
      aria-expanded={open}
      // The whole sentence for a screen reader: "Your credit" and a bare "$25"
      // read as two unrelated words.
      aria-label={t("You have a ${amount} credit with us", { amount: figure })}
      className={`relative block w-full overflow-hidden px-3 py-1.5 text-left ${theme.creditRibbon}`}
    >
      {/* The sheen that sweeps across now and then: the one bit of motion that
          says "this is good news, look" without a badge or a bounce. Stops
          under prefers-reduced-motion (index.css). */}
      <span aria-hidden className="tibook-credit-shine pointer-events-none absolute inset-y-0 left-0 w-1/3" />
      <span className="relative flex items-center gap-2">
        <svg aria-hidden className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H7.5a2.5 2.5 0 010-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 000-5C13 2 12 7 12 7z" />
        </svg>
        <span className="min-w-0 flex-1 truncate text-sm font-bold">
          {t("Your credit")}
          {/* Where there is room, the one line that makes it worth something:
              it comes off the next payment by itself, nothing to claim. */}
          <span className="hidden font-medium opacity-80 sm:inline"> · {t("It comes off what you pay next.")}</span>
        </span>
        <span className="shrink-0 text-lg font-extrabold tabular-nums leading-none">${figure}</span>
        <svg
          aria-hidden
          className={`h-4 w-4 shrink-0 opacity-70 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </span>
      {open && (
        <span className="relative mt-1 block text-xs font-medium leading-relaxed">
          {t("You have a ${amount} credit with us", { amount: figure })}
          {reason && <> · {reason}</>}
          {" · "}
          {t("It comes off what you pay next.")}
        </span>
      )}
    </button>
  );
};

export default GuestCreditRibbon;
