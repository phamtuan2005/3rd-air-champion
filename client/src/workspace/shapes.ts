import { round } from "./geometry";

// Hold the pen still at the end of a stroke and a wobbly shape becomes a clean
// one: a straight line, a circle or ellipse, a triangle, a rectangle, or a
// polygon of up to six sides. The answer is still an ordinary pen stroke --
// just tidier points -- so it saves, erases, lassoes and undoes like any other.
//
// Deliberately cautious. A stroke that does not clearly look like one of these
// stays exactly as drawn: a student pausing mid-word must not have their
// handwriting turned into a hexagon.
//
// Points are [x0, y0, x1, y1, ...] in page units (both axes fractions of the
// page WIDTH), so a circle on the page is a circle here too.

type Point = [number, number];

// Below this a stroke is a dot or a tick, not a shape.
const MIN_SIZE = 0.015;
const CIRCLE_POINTS = 72;

const pairs = (flat: number[]): Point[] => {
  const out: Point[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
  return out;
};
const flat = (points: Point[]): number[] => points.flatMap(([x, y]) => [round(x), round(y)]);
const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Ramer–Douglas–Peucker: the few points that keep a path's shape within `tolerance`. */
function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points;
  const first = points[0];
  const last = points[points.length - 1];
  let worst = 0;
  let at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = toSegment(points[i], first, last);
    if (d > worst) [worst, at] = [d, i];
  }
  if (worst <= tolerance) return [first, last];
  return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}

// The angle at b, in degrees, between a and c.
function angleAt(a: Point, b: Point, c: Point): number {
  const v1 = [a[0] - b[0], a[1] - b[1]];
  const v2 = [c[0] - b[0], c[1] - b[1]];
  const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(v1[0], v1[1]) * Math.hypot(v2[0], v2[1]) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

// Within a few degrees of level or upright, it was meant to be level or upright.
function squareUp(a: Point, b: Point): [Point, Point] {
  const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  const off = Math.abs(((angle % 90) + 90) % 90);
  if (off > 5 && off < 85) return [a, b];
  const level = Math.abs(Math.sin((angle * Math.PI) / 180)) < 0.5;
  const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return level ? [[a[0], mid[1]], [b[0], mid[1]]] : [[mid[0], a[1]], [mid[0], b[1]]];
}

function ellipse(cx: number, cy: number, rx: number, ry: number): Point[] {
  const out: Point[] = [];
  for (let i = 0; i <= CIRCLE_POINTS; i++) {
    const a = (i / CIRCLE_POINTS) * 2 * Math.PI;
    out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return out;
}

/** The clean version of a held stroke, or null to leave it as drawn. */
export function cleanShape(stroke: number[]): number[] | null {
  const points = pairs(stroke);
  if (points.length < 4) return null;

  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const diagonal = Math.hypot(maxX - minX, maxY - minY);
  if (diagonal < MIN_SIZE) return null;

  let length = 0;
  for (let i = 1; i < points.length; i++) length += dist(points[i - 1], points[i]);
  const first = points[0];
  const last = points[points.length - 1];

  // ---- Open: only a straight line. An open curve is too often a letter.
  if (dist(first, last) > 0.2 * length) {
    const chord = dist(first, last);
    const wobble = Math.max(...points.map((p) => toSegment(p, first, last)));
    if (wobble < 0.06 * chord && length < 1.15 * chord) return flat(squareUp(first, last));
    return null;
  }

  // ---- Closed: a circle or ellipse first. Measured against the box it
  // fills, every point of a true ellipse is the same "distance" out.
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = (maxX - minX) / 2;
  const ry = (maxY - minY) / 2;
  if (rx > 0 && ry > 0) {
    const reach = points.map(([x, y]) => Math.hypot((x - cx) / rx, (y - cy) / ry));
    const mean = reach.reduce((s, r) => s + r, 0) / reach.length;
    const spread = Math.sqrt(reach.reduce((s, r) => s + (r - mean) ** 2, 0) / reach.length) / mean;
    if (spread < 0.08) {
      // Near enough round is round: nobody draws a 5% ellipse on purpose.
      if (Math.abs(rx - ry) / Math.max(rx, ry) < 0.12) {
        const r = (rx + ry) / 2;
        return flat(ellipse(cx, cy, r, r));
      }
      return flat(ellipse(cx, cy, rx, ry));
    }
  }

  // ---- Or a polygon: its corners, found from the point furthest from the
  // start so the simplification does not depend on where the pen began.
  const loop = [...points, first];
  let far = 0;
  for (let i = 1; i < loop.length; i++) if (dist(loop[i], first) > dist(loop[far], first)) far = i;
  const tolerance = 0.06 * diagonal;
  let corners = [...simplify(loop.slice(0, far + 1), tolerance).slice(0, -1), ...simplify(loop.slice(far), tolerance).slice(0, -1)];

  // Corners left by a shaky stretch of what was meant to be one straight side.
  let changed = true;
  while (changed && corners.length > 3) {
    changed = false;
    for (let i = 0; i < corners.length; i++) {
      const prev = corners[(i - 1 + corners.length) % corners.length];
      const next = corners[(i + 1) % corners.length];
      if (angleAt(prev, corners[i], next) > 155 || dist(prev, corners[i]) < 0.12 * diagonal) {
        corners = corners.filter((_, j) => j !== i);
        changed = true;
        break;
      }
    }
  }
  if (corners.length < 3 || corners.length > 6) return null;

  // Every point drawn must lie near the clean outline, or it was not this shape.
  const ring = [...corners, corners[0]];
  const misfit = Math.max(...points.map((p) => Math.min(...ring.slice(1).map((b, i) => toSegment(p, ring[i], b)))));
  if (misfit > 0.08 * diagonal) return null;

  // Four right-ish corners is a rectangle. Square to the page when nearly so.
  if (corners.length === 4) {
    const square = corners.every((c, i) => Math.abs(angleAt(corners[(i + 3) % 4], c, corners[(i + 1) % 4]) - 90) < 15);
    const [a, b] = squareUp(corners[0], corners[1]);
    const upright = a[0] === b[0] || a[1] === b[1];
    if (square && upright) {
      const box: Point[] = [[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]];
      return flat([...box, box[0]]);
    }
  }
  return flat(ring);
}
