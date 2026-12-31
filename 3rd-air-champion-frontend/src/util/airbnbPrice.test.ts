import { describe, expect, it } from "vitest";
import { airbnbPriceProblem, daysAgoWords, tibookPriceFrom } from "./airbnbPrice";

// TiBook's price is the price AirBnB shows less the 15% AirBnB keeps (host,
// 2026-12-31). The server saves it; TiMag shows it as the host types.

describe("the TiBook price from an AirBnB price", () => {
  it("is 15% less, to the whole dollar", () => {
    expect(tibookPriceFrom(88)).toBe(75); // 74.80
    expect(tibookPriceFrom(100)).toBe(85);
    expect(tibookPriceFrom(65)).toBe(55); // 55.25
    expect(tibookPriceFrom(90)).toBe(77); // 76.50 rounds up
  });
});

describe("an AirBnB price the host types", () => {
  it("is fine when it is a price", () => {
    expect(airbnbPriceProblem(88)).toBe("");
    expect(airbnbPriceProblem(88.5)).toBe("");
  });

  it("is refused at $0, below, too high, or not a number", () => {
    for (const bad of [0, -1, 2001, NaN, "88", null, undefined]) expect(airbnbPriceProblem(bad)).not.toBe("");
  });
});

describe("when the AirBnB price was typed", () => {
  it("reads in the house's own days", () => {
    expect(daysAgoWords("2026-12-31", "2026-12-31")).toBe("today");
    expect(daysAgoWords("2026-12-30", "2026-12-31")).toBe("yesterday");
    expect(daysAgoWords("2026-12-28", "2027-01-01")).toBe("4 days ago");
  });
});
