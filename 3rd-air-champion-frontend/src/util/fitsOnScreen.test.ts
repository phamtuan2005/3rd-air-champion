import { describe, expect, it } from "vitest";
import { fitsWithin } from "./fitsOnScreen";

describe("fitsWithin", () => {
  it("fits when the text is narrower than its box", () => {
    expect(fitsWithin(120, 200)).toBe(true);
    expect(fitsWithin(200, 200)).toBe(true);
  });

  it("does not fit when the text runs past the edge", () => {
    expect(fitsWithin(260, 200)).toBe(false);
    expect(fitsWithin(201.5, 200)).toBe(false);
  });

  // A fraction of a pixel over is rounding, not a cut-off name.
  it("forgives a sub-pixel overrun", () => {
    expect(fitsWithin(200.6, 200)).toBe(true);
  });

  // Before the box has a width there is nothing to measure against: keep the
  // names rather than flashing the count.
  it("treats a box with no width yet as fitting", () => {
    expect(fitsWithin(300, 0)).toBe(true);
    expect(fitsWithin(300, NaN)).toBe(true);
  });
});
