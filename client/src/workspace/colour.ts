import { HEX_COLOUR, isNamedInk, type HexColour, type InkColour, type NamedInk } from "@tilearn/shared";
import type { CSSProperties } from "react";

// Pages are always drawn white, even in dark mode (a PDF has its own colours),
// so ink on them keeps its light-mode colours rather than following the theme.
export const PAGE_INK: Record<NamedInk, string> = {
  ink: "#1d1d1b",
  grey: "#7a7a75",
  red: "#d93025",
  orange: "#ef7d00",
  yellow: "#f5c400",
  green: "#188038",
  teal: "#00897b",
  sky: "#2fa4e7",
  blue: "#1a56db",
  purple: "#8e44ad",
  pink: "#e8448f",
  brown: "#8d5524",
};

/** The colour to draw a mark in on a page: a named ink's page colour, or the student's own hex as it is. */
export const pageInk = (c: InkColour): string => (isNamedInk(c) ? PAGE_INK[c] : c);

/**
 * A board box or line in this colour. Named colours are classes, with a light
 * and a dark version in styles.css; the student's own colour has no dark
 * version to pick, so its fill is mixed into the surface instead, which reads
 * as a tint on either theme.
 */
export const boardColour = (c: InkColour): { className: string; style?: CSSProperties } =>
  isNamedInk(c)
    ? { className: `colour-${c}` }
    : {
        className: "colour-custom",
        style: { "--node-line": c, "--node-bg": `color-mix(in srgb, ${c} 18%, var(--surface))` } as CSSProperties,
      };

// The colour wheel's arithmetic, kept out of the component so it can be tested.
//
// The wheel is HSV, not HSL: round the rim is the hue, out from the centre is
// how strong it is, and the slider underneath is brightness. In HSL the rim of
// a wheel at full lightness is white, so a student dragging out to "the most
// red" would get pink.

export interface Hsv {
  /** 0–360, round the wheel, red at the top. */
  h: number;
  /** 0–1, from white at the centre to full colour at the rim. */
  s: number;
  /** 0–1, the brightness slider. */
  v: number;
}

const byte = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 255).toString(16).padStart(2, "0");

export function hsvToHex({ h, s, v }: Hsv): HexColour {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return `#${byte(f(5))}${byte(f(3))}${byte(f(1))}`;
}

export function hexToHsv(hex: HexColour): Hsv {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

/**
 * What the student typed in the hex box, as a colour TiLearn can save, or
 * null while it is not one yet. Forgiving about the shape people copy colours
 * in -- with or without the #, capitals, the three-digit short form -- and
 * strict about the result, which is always lowercase #rrggbb.
 */
export function readHex(typed: string): HexColour | null {
  let digits = typed.trim().replace(/^#/, "").toLowerCase();
  if (/^[0-9a-f]{3}$/.test(digits)) digits = digits.replace(/./g, (d) => d + d);
  const hex = `#${digits}`;
  return HEX_COLOUR.test(hex) ? (hex as HexColour) : null;
}

/**
 * Where a point on the wheel lands, given its offset from the centre as a
 * fraction of the radius (y down, as on screen). Past the rim it holds at the
 * rim, so a drag that overshoots keeps the strongest colour instead of jumping.
 */
export function wheelPoint(x: number, y: number): { h: number; s: number } {
  // Red at the top, going clockwise, as the conic gradient in styles.css draws it.
  let h = (Math.atan2(x, -y) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { h, s: Math.min(1, Math.hypot(x, y)) };
}
