import type { Fn } from "./mathFunction";

// Turning functions into lines on a graph: where to sample, how tall the graph
// should be when the student has not said, and which numbers go on the axes.

export interface Range {
  min: number;
  max: number;
}

// Enough that a curve looks smooth at the largest size a graph can be on a
// page, few enough to redraw while the student types.
export const SAMPLES = 400;

/** The function at evenly spaced x across the range. Non-numbers (a log of a negative) come back as NaN. */
export function sample(fn: Fn, x: Range, n = SAMPLES): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const xi = x.min + ((x.max - x.min) * i) / n;
    let y: number;
    try {
      y = fn(xi);
    } catch {
      y = NaN;
    }
    out.push([xi, Number.isFinite(y) ? y : NaN]);
  }
  return out;
}

/**
 * The y range when the student left it on Auto: what the curves actually do,
 * with a little room above and below.
 *
 * The very top and bottom 2% of values are ignored, or one asymptote -- tan x,
 * 1/x -- would squash everything else into a flat line along the axis.
 */
export function autoRange(curves: [number, number][][]): Range {
  const ys = curves.flat().map(([, y]) => y).filter(Number.isFinite).sort((a, b) => a - b);
  if (ys.length === 0) return { min: -10, max: 10 };
  const cut = Math.floor(ys.length * 0.02);
  let min = ys[cut];
  let max = ys[ys.length - 1 - cut];
  // Flat compared with where it is, not with 1: y = 1e12 + sin x/1000 is a
  // flat line too, and an absolute 1e-9 let it through as a span far too fine
  // for the ticks to step along.
  if (max - min <= Math.max(1e-9, Math.abs(min) * 1e-9, Math.abs(max) * 1e-9)) {
    // A flat line: give it some height, centred on where it is -- at least
    // 1 each way, and more far from 0, where adding 1 might change nothing.
    const lift = Math.max(1, Math.abs(max) * 0.1);
    min -= lift;
    max += lift;
  }
  const pad = (max - min) * 0.1;
  return { min: min - pad, max: max + pad };
}

/** Round-number ticks (steps of 1, 2 or 5 of a power of ten), about `count` of them. */
export function ticks(range: Range, count = 6): number[] {
  const span = range.max - range.min;
  if (!(span > 0)) return [];
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power;
  if (!(step > 0) || !Number.isFinite(step)) return [];
  // Counted in whole steps rather than adding step to v each time: far from 0
  // a step can be smaller than the gap between two floating-point numbers
  // (a span of 4 around 1e16), so v += step never moved and the loop never
  // ended, freezing the page. The cap keeps a broken range from asking for
  // millions of ticks.
  const first = Math.ceil(range.min / step);
  const last = Math.floor(range.max / step + 1e-9);
  if (!Number.isFinite(first) || !Number.isFinite(last) || last - first > count * 10) return [];
  const decimals = Math.min(100, Math.max(0, -Math.floor(Math.log10(step))));
  const out: number[] = [];
  // Counted from 0, not from `first`: past 2^53, first + 1 is first again.
  for (let j = 0; j <= last - first; j++) {
    // Floating point leaves 0.30000000000000004; snap to the step's own decimals.
    const v = Number(((first + j) * step).toFixed(decimals));
    // Far from 0 two steps can round to the same number; one tick is enough.
    if (out[out.length - 1] !== v) out.push(v);
  }
  return out;
}

/**
 * The curve as lines to draw, broken wherever it stops being a curve: where
 * the function has no value (sqrt of a negative), and across an asymptote,
 * where one point is far above the graph and the next far below. Joining
 * those would draw a vertical line through tan x that is not part of it.
 */
export function pieces(points: [number, number][], y: Range): [number, number][][] {
  const out: [number, number][][] = [];
  let current: [number, number][] = [];
  const height = y.max - y.min;
  const middle = (y.min + y.max) / 2;
  const step = (a: [number, number] | undefined, b: [number, number] | undefined) =>
    a && b && Number.isFinite(a[1]) && Number.isFinite(b[1]) ? b[1] - a[1] : NaN;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[i - 1];
    const jump = step(prev, p);
    let leap = false;
    if (Number.isFinite(jump) && Math.sign(p[1] - middle) !== Math.sign(prev[1] - middle)) {
      // An asymptote goes one way into the jump and carries on the same way
      // out of it -- tan x climbs, drops from top to bottom, climbs again --
      // so the jump runs against the steps on both sides of it. A steep
      // curve that is really one piece (x^3, 1000x) runs the same way
      // throughout. This used to be "a leap of more than twice the graph's
      // height", which missed every asymptote of tan x on -20..20 with Auto:
      // with samples that far apart the jump is only a little taller than
      // the graph, and vertical lines were drawn through it.
      const before = step(points[i - 2], prev);
      const after = step(p, points[i + 1]);
      const against = (s: number) => !Number.isFinite(s) || (s !== 0 && Math.sign(s) !== Math.sign(jump));
      const known = [before, after].filter(Number.isFinite);
      // Against its neighbours alone is also what a fast wiggle sampled too
      // coarsely looks like (sin 200x), so the jump must also stand out:
      // taller than the graph, or well over its neighbouring steps.
      const standsOut = Math.abs(jump) > height || (known.length > 0 && known.every((s) => Math.abs(jump) > 2 * Math.abs(s)));
      leap = known.length === 0 ? Math.abs(jump) > height * 2 : against(before) && against(after) && standsOut;
    }
    const broken = !Number.isFinite(p[1]) || leap;
    if (broken && current.length) {
      if (current.length > 1) out.push(current);
      current = [];
    }
    if (Number.isFinite(p[1])) current.push(p);
  }
  if (current.length > 1) out.push(current);
  return out;
}

/** A tick number as short as it can be written: 0.5, 2, 1e+6. */
export const tickLabel = (v: number) => (Math.abs(v) >= 1e5 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(0) : String(v));
