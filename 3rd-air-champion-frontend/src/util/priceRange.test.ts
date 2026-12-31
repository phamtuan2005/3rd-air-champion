import { describe, expect, it } from "vitest";
import { priceRangeOf, priceRangeText } from "./priceRange";

describe("priceRangeOf", () => {
  // Booking is instant at the room's rate (2026-12-31), so a stranger is shown
  // that rate, not the $55–$65 range they were shown before.
  it("is the room's own rate, printed once", () => {
    expect(priceRangeOf(55)).toEqual({ min: 55, max: 55 });
    expect(priceRangeText(priceRangeOf(55)!)).toBe("$55");
  });

  it("still spans several rooms, cheapest to dearest", () => {
    expect(priceRangeText({ min: 55, max: 85 })).toBe("$55–$85");
  });

  // A room with no rate would otherwise show "$0", which reads as a bug.
  it("gives no price for a room with no rate", () => {
    expect(priceRangeOf(0)).toBeNull();
    expect(priceRangeOf(undefined)).toBeNull();
    expect(priceRangeOf(null)).toBeNull();
    expect(priceRangeOf(NaN)).toBeNull();
    expect(priceRangeOf(-5)).toBeNull();
  });

  it("prints cents only when there are some", () => {
    expect(priceRangeText(priceRangeOf(54.9)!)).toBe("$54.90");
  });
});
