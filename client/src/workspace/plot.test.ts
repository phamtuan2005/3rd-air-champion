import { describe, expect, it } from "vitest";
import { autoRange, pieces, sample, ticks } from "./plot";

describe("drawing a function", () => {
  it("samples across the whole range, ends included", () => {
    const points = sample((x) => x * x, { min: -2, max: 2 }, 4);
    expect(points).toEqual([[-2, 4], [-1, 1], [0, 0], [1, 1], [2, 4]]);
  });

  it("marks where a function has no value instead of failing", () => {
    const points = sample(Math.sqrt, { min: -1, max: 1 }, 2);
    expect(points[0][1]).toBeNaN();
    expect(points[2][1]).toBe(1);
  });

  it("leaves a gap where the function has no value", () => {
    const parts = pieces(sample(Math.sqrt, { min: -4, max: 4 }, 8), { min: 0, max: 2 });
    expect(parts).toHaveLength(1);
    expect(parts[0][0][0]).toBe(0);
  });

  // tan x jumps from far above to far below at every asymptote; a joined line
  // there would be a vertical stroke that is no part of the graph.
  it("does not join the two sides of an asymptote", () => {
    const parts = pieces(sample(Math.tan, { min: -3, max: 3 }, 400), { min: -5, max: 5 });
    expect(parts.length).toBeGreaterThanOrEqual(3);
  });

  it("joins a steep curve that really is one piece", () => {
    const parts = pieces(sample((x) => x ** 3, { min: -3, max: 3 }, 400), { min: -27, max: 27 });
    expect(parts).toHaveLength(1);
    // Steeper than the graph is tall between two samples, but one line.
    expect(pieces(sample((x) => 1000 * x, { min: -5, max: 5 }, 400), { min: -10, max: 10 })).toHaveLength(1);
  });

  // With samples 0.1 apart the jump at each asymptote is only a little
  // taller than the Auto range, and the old rule drew vertical lines there.
  it("breaks tan x at every asymptote on a wide range with Auto", () => {
    const points = sample(Math.tan, { min: -20, max: 20 });
    const parts = pieces(points, autoRange([points]));
    // tan x has 12 asymptotes between -20 and 20, so 13 pieces.
    expect(parts).toHaveLength(13);
  });

  it("does not chop up a fast wiggle drawn with too few samples", () => {
    const parts = pieces(sample((x) => Math.sin(200 * x), { min: -5, max: 5 }), { min: -1.2, max: 1.2 });
    expect(parts).toHaveLength(1);
  });
});

describe("the y range on Auto", () => {
  it("fits the curve with a little room", () => {
    const range = autoRange([sample((x) => x * x, { min: -2, max: 2 })]);
    expect(range.min).toBeLessThan(0);
    expect(range.min).toBeGreaterThan(-1);
    expect(range.max).toBeGreaterThan(4);
    expect(range.max).toBeLessThan(5);
  });

  it("is not flattened by an asymptote", () => {
    const range = autoRange([sample((x) => 1 / x, { min: -5, max: 5 }, 401)]);
    expect(range.max).toBeLessThan(100);
  });

  it("gives a flat line some height, and nothing a sensible default", () => {
    const flat = autoRange([sample(() => 3, { min: 0, max: 1 })]);
    expect(flat.min).toBeLessThan(3);
    expect(flat.max).toBeGreaterThan(3);
    expect(autoRange([sample(() => NaN, { min: 0, max: 1 })])).toEqual({ min: -10, max: 10 });
  });
});

describe("numbers along the axes", () => {
  it("lands on round numbers", () => {
    expect(ticks({ min: -5, max: 5 })).toEqual([-4, -2, 0, 2, 4]);
    expect(ticks({ min: 0, max: 1 })).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(ticks({ min: -100, max: 1000 })).toEqual([0, 200, 400, 600, 800, 1000]);
  });

  it("has none for a range that is not one", () => {
    expect(ticks({ min: 3, max: 3 })).toEqual([]);
  });

  // A step of 1 at 1e16 is below floating-point resolution: adding it to the
  // tick did nothing, and the loop froze the page.
  it("finishes for a tiny span far from 0", () => {
    const found = ticks({ min: 1e16, max: 1e16 + 4 });
    expect(found.length).toBeLessThanOrEqual(60);
    expect(ticks({ min: 1e300, max: 1e300 * (1 + 1e-15) }).length).toBeLessThanOrEqual(60);
  });

  it("gives a nearly flat line far from 0 a height the ticks can step along", () => {
    const range = autoRange([sample((x) => 1e12 + Math.sin(x) / 1e6, { min: 0, max: 1 })]);
    expect(range.max - range.min).toBeGreaterThan(1);
    expect(ticks(range).length).toBeGreaterThan(1);
  });
});
