/**
 * The TiLearn mark: "Ti" cut out of a rounded tile, with a set square resting
 * in the crook of the T and the dot of the i picking up the accent colour.
 *
 * The set square and the T share an edge — the triangle's vertical leg is the
 * right-hand side of the T's stem, which is why the triangle is drawn first and
 * the letters over the top of it. That overlap is the whole idea: it is one
 * shape doing two jobs rather than a triangle parked next to a letter.
 *
 * Everything sits on the baseline y = 24: the T as a capital, the i beside it,
 * and the triangle on its foot. The triangle is drawn to 23.3 rather than 24
 * because its 1.4 stroke is centred on the path and so paints 0.7 past it —
 * drawn to 24 it hung a blue lip below the letters.
 *
 * Drawn rather than set in type, because the topbar's font is whatever the
 * system has — the same two letters landed differently on a Mac and on Windows,
 * and a logo that moves is not a logo. The letterforms here are rectangles, so
 * they are the same everywhere and stay readable down to the 16px a browser tab
 * gives them. The triangle keeps a stroke of its own fill so its corners round
 * off like the letters do.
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
      <rect width="32" height="32" rx="8" fill="var(--text)" />
      <path d="M11.7 23.3 V15.1 L19.9 23.3 Z" fill="var(--brand)" stroke="var(--brand)" strokeWidth="1.4" strokeLinejoin="round" />
      <rect x="6.5" y="7.2" width="11.4" height="3.3" rx="1.3" fill="var(--bg)" />
      <rect x="10.6" y="7.2" width="3.3" height="16.8" rx="1.3" fill="var(--bg)" />
      <rect x="21.7" y="13.2" width="3.3" height="10.8" rx="1.3" fill="var(--bg)" />
      <circle cx="23.35" cy="9.3" r="2.1" fill="var(--brand)" />
    </svg>
  );
}
