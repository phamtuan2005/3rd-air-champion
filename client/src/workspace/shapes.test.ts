import { describe, expect, it } from "vitest";
import { cleanShape } from "./shapes";

// Strokes the way a hand draws them: points along a path, each nudged a
// little, with the same nudges every run so the tests do not flicker.
let seed = 1;
const wobble = (size: number) => {
  seed = (seed * 16807) % 2147483647;
  return ((seed / 2147483647) * 2 - 1) * size;
};

function drawn(path: (t: number) => [number, number], steps = 60, shake = 0.003): number[] {
  seed = 1;
  const out: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const [x, y] = path(i / steps);
    out.push(x + wobble(shake), y + wobble(shake));
  }
  return out;
}

const circle = (cx: number, cy: number, rx: number, ry = rx) => (t: number): [number, number] => [
  cx + rx * Math.cos(t * 2 * Math.PI),
  cy + ry * Math.sin(t * 2 * Math.PI),
];

function polygon(corners: [number, number][]) {
  const ring = [...corners, corners[0]];
  return (t: number): [number, number] => {
    const s = t * corners.length;
    const i = Math.min(corners.length - 1, Math.floor(s));
    const f = s - i;
    return [ring[i][0] + (ring[i + 1][0] - ring[i][0]) * f, ring[i][1] + (ring[i + 1][1] - ring[i][1]) * f];
  };
}

const pointsOf = (flat: number[]) => flat.length / 2;
const xsOf = (flat: number[]) => flat.filter((_, i) => i % 2 === 0);
const ysOf = (flat: number[]) => flat.filter((_, i) => i % 2 === 1);

describe("a held stroke becoming a clean shape", () => {
  it("straightens a line, and levels one that was nearly level", () => {
    const line = cleanShape(drawn((t) => [0.1 + 0.4 * t, 0.3 + 0.01 * t]))!;
    expect(pointsOf(line)).toBe(2);
    expect(line[1]).toBeCloseTo(line[3], 4);

    const slope = cleanShape(drawn((t) => [0.1 + 0.3 * t, 0.1 + 0.3 * t]))!;
    expect(pointsOf(slope)).toBe(2);
    expect(slope[3] - slope[1]).toBeGreaterThan(0.25);
  });

  it("rounds a wobbly circle into a true one", () => {
    const shape = cleanShape(drawn(circle(0.5, 0.5, 0.1), 80))!;
    expect(pointsOf(shape)).toBeGreaterThan(40);
    const width = Math.max(...xsOf(shape)) - Math.min(...xsOf(shape));
    const height = Math.max(...ysOf(shape)) - Math.min(...ysOf(shape));
    expect(width).toBeCloseTo(height, 4);
  });

  it("keeps an ellipse an ellipse", () => {
    const shape = cleanShape(drawn(circle(0.5, 0.5, 0.2, 0.08), 80))!;
    const width = Math.max(...xsOf(shape)) - Math.min(...xsOf(shape));
    const height = Math.max(...ysOf(shape)) - Math.min(...ysOf(shape));
    expect(width / height).toBeGreaterThan(2);
  });

  it("squares up a rectangle to the page", () => {
    const shape = cleanShape(drawn(polygon([[0.2, 0.2], [0.6, 0.21], [0.59, 0.45], [0.21, 0.44]]), 80))!;
    expect(pointsOf(shape)).toBe(5); // four corners, closed
    expect(new Set(xsOf(shape)).size).toBe(2);
    expect(new Set(ysOf(shape)).size).toBe(2);
  });

  it("keeps a turned square turned", () => {
    const shape = cleanShape(drawn(polygon([[0.5, 0.2], [0.7, 0.4], [0.5, 0.6], [0.3, 0.4]]), 80))!;
    expect(pointsOf(shape)).toBe(5);
    expect(new Set(xsOf(shape)).size).toBeGreaterThan(2);
  });

  it("finds a triangle's three corners", () => {
    const shape = cleanShape(drawn(polygon([[0.5, 0.2], [0.7, 0.5], [0.3, 0.5]]), 75))!;
    expect(pointsOf(shape)).toBe(4);
  });

  // The cautious half: handwriting must survive a pause.
  it("leaves alone what is not clearly a shape", () => {
    expect(cleanShape(drawn((t) => [0.1 + 0.4 * t, 0.3 + 0.05 * Math.sin(t * 12)]))).toBeNull(); // a wavy line
    expect(cleanShape(drawn((t) => [0.5 + 0.1 * Math.cos(t * Math.PI), 0.5 + 0.1 * Math.sin(t * Math.PI)]))).toBeNull(); // an arc, a "c"
    expect(cleanShape(drawn(circle(0.5, 0.5, 0.004)))).toBeNull(); // a dot
    expect(cleanShape(drawn((t) => [0.3 + 0.2 * t + 0.05 * Math.sin(t * 40), 0.4 + 0.06 * Math.cos(t * 23)], 120))).toBeNull(); // a scribble
  });
});
