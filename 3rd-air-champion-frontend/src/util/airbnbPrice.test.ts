import { describe, expect, it } from "vitest";
import { airbnbPriceProblem, daysAgoWords, isPeakNight, nightlyRate, parseAirbnbPrices, roomRates, tibookPriceFrom } from "./airbnbPrice";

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

// "Monday, Tue, Wed, Thurs peak, Friday, Sat, Sun low" (host, 2026-12-31): one
// pasted AirBnB range is the two prices, high for weeknights, low for weekends.
describe("what the host pastes from AirBnB", () => {
  it("reads a range either way round, with or without dollar signs", () => {
    expect(parseAirbnbPrices("$99 - $106")).toEqual({ low: 99, high: 106 });
    expect(parseAirbnbPrices("$99 \u2013 $106")).toEqual({ low: 99, high: 106 });
    expect(parseAirbnbPrices("106-99")).toEqual({ low: 99, high: 106 });
  });

  it("reads one price as every night's", () => {
    expect(parseAirbnbPrices("$106")).toEqual({ low: 106, high: 106 });
    expect(parseAirbnbPrices("88.5")).toEqual({ low: 88.5, high: 88.5 });
  });

  it("finds the price in AirBnB's whole selection, not the dates or the night counts", () => {
    const pasted = "January 2027\nJan 1 \u2013 6\nMixed availability\n2 nights open\n4 nights blocked\nEdit\nPrice per night\n$99 - $106\nCustom settings";
    expect(parseAirbnbPrices(pasted)).toEqual({ low: 99, high: 106 });
  });

  it("finds nothing in words alone", () => {
    expect(parseAirbnbPrices("")).toBeNull();
    expect(parseAirbnbPrices("Price per night")).toBeNull();
  });
});

describe("a room's price night by night", () => {
  // $99 - $106 on AirBnB: $84 Fri-Sun, $90 Mon-Thu.
  const room = { price: 84, peakPrice: 90 };

  it("is the busy-night rate Monday to Thursday, by the UTC day of the key", () => {
    // 2027-01-04 is a Monday, 2027-01-07 a Thursday.
    for (const n of ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"]) {
      expect(isPeakNight(n)).toBe(true);
      expect(nightlyRate(room, n)).toBe(90);
    }
  });

  it("is the quiet rate Friday to Sunday", () => {
    for (const n of ["2027-01-08", "2027-01-09", "2027-01-10"]) {
      expect(isPeakNight(n)).toBe(false);
      expect(nightlyRate(room, n)).toBe(84);
    }
  });

  it("prices a Thursday-to-Saturday stay as one busy night and one quiet one", () => {
    const total = ["2027-01-07", "2027-01-08"].reduce((s, n) => s + nightlyRate(room, n), 0);
    expect(total).toBe(90 + 84);
  });

  it("is one price every night for a room with no busy-night rate", () => {
    expect(nightlyRate({ price: 75 }, "2027-01-05")).toBe(75);
    expect(nightlyRate({ price: 75, peakPrice: null }, "2027-01-05")).toBe(75);
    expect(roomRates({ price: 75 })).toEqual([75]);
    expect(roomRates(room)).toEqual([84, 90]);
  });
});
