/**
 * The TiLearn mark: "Ti" cut out of a sheet of notes, its top-right corner
 * folded down, with the i drawn as a pencil. The two blue touches are the
 * fold and the pencil's lead; everything else is the tile and the letters.
 *
 * It replaced a plain "Ti" with a blue dot, which was calm but said nothing
 * about studying, and before that a set square in the crook of the T, which
 * at the 30px of the top bar and the 16px of a browser tab read as a blue
 * smudge. The fold changes the tile's outline, so it still reads at 16px
 * where a detail drawn inside the tile would not.
 *
 * The fold is 7.5 units square (x 24.5–32, y 0–7.5). At 6 it all but vanished
 * at 16px, and a bigger fold would have run into the dot of the i, so the
 * letters sit 1.2 left of centre to give it room: the dot now ends at x 24.25.
 * The dot stays the letter colour: a third blue touch next to the fold made
 * the corner busy.
 *
 * Everything sits on the baseline y = 24: the T as a capital, the pencil's
 * point on it. The pencil's tips carry a thin stroke of their own fill so the
 * points round off like the letters' corners do.
 *
 * Drawn rather than set in type, because the topbar's font used to be
 * whatever the system had — the same two letters landed differently on a Mac
 * and on Windows, and a logo that moves is not a logo.
 *
 * The tile and the letters come from the theme, so the mark inverts by itself
 * in dark mode. The blue does not: it is --brand rather than --accent, because
 * it sits on the tile rather than on the page, and --accent in dark mode is a
 * pale periwinkle chosen to carry on a dark background — on the near-white
 * dark-mode tile it went washy.
 *
 * The same shapes are in client/public/icon.svg
 * for the tab, which cannot reach these variables and carries its own copy of
 * the palette — change one and change the other.
 */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden focusable="false">
      <path d="M8 0 H24.5 L32 7.5 V24 Q32 32 24 32 H8 Q0 32 0 24 V8 Q0 0 8 0 Z" fill="var(--text)" />
      <path d="M24.5 0 L32 7.5 H26.5 Q24.5 7.5 24.5 5.5 Z" fill="var(--brand)" />
      <rect x="5.3" y="7.2" width="11.4" height="3.3" rx="1.3" fill="var(--bg)" />
      <rect x="9.4" y="7.2" width="3.3" height="16.8" rx="1.3" fill="var(--bg)" />
      <rect x="20.5" y="13.2" width="3.3" height="7.2" rx="1" fill="var(--bg)" />
      <path d="M20.5 21.1 H23.8 L22.15 24.3 Z" fill="var(--bg)" stroke="var(--bg)" strokeWidth="0.5" strokeLinejoin="round" />
      <path d="M21.4 22.85 H22.9 L22.15 24.3 Z" fill="var(--brand)" stroke="var(--brand)" strokeWidth="0.5" strokeLinejoin="round" />
      <circle cx="22.15" cy="9.3" r="2.1" fill="var(--bg)" />
    </svg>
  );
}
