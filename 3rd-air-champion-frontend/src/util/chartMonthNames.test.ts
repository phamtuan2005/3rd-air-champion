import { describe, expect, it } from "vitest";
import { MOST_MONTH_NAMES, chartMonthNames } from "./chartMonthNames";

// The host sent a picture of four bars with Sep, Oct and Dec under them and
// asked why November was not shown. Its bar was there; its name was not.

// `count` months in a row, the first one being `from` ("yyyy-MM").
const monthsFrom = (from: string, count: number) => {
  const [y, m] = from.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const n = y * 12 + (m - 1) + i;
    return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
  });
};
const named = (months: string[]) => chartMonthNames(months).map((n) => months[n.index]);

describe("the names under a month chart", () => {
  it("names November when the chart is September to December", () => {
    const months = monthsFrom("2026-09", 4);
    expect(named(months)).toEqual(["2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(chartMonthNames(months).every((n) => n.year === null)).toBe(true);
  });

  it("still names every month once the chart runs into a new year", () => {
    const months = monthsFrom("2026-09", 5);
    expect(named(months)).toEqual(months);
    // The year is said twice, not five times.
    expect(chartMonthNames(months).map((n) => n.year)).toEqual(["2026", null, null, null, "2027"]);
  });

  it("names every month for as long as the names fit, then every second", () => {
    expect(named(monthsFrom("2026-09", MOST_MONTH_NAMES))).toHaveLength(MOST_MONTH_NAMES);
    expect(named(monthsFrom("2026-09", MOST_MONTH_NAMES + 1))).toEqual([
      "2026-10", "2026-12", "2027-02", "2027-04",
    ]);
  });

  it("names every second month of 12 months, which is 13 bars on most days", () => {
    const months = monthsFrom("2025-12", 13);
    expect(named(months)).toEqual([
      "2025-12", "2026-02", "2026-04", "2026-06", "2026-08", "2026-10", "2026-12",
    ]);
    expect(chartMonthNames(months).map((n) => n.year)).toEqual([
      "2025", "2026", null, null, null, null, null,
    ]);
  });

  it("puts the year under the first name of that year when January is skipped", () => {
    const names = chartMonthNames(monthsFrom("2026-03", 12)); // Mar 2026 to Feb 2027
    expect(names[names.length - 1]).toEqual({ index: 11, year: "2027" });
  });

  it("never crowds a long history, and always names this month", () => {
    for (let count = 1; count <= 120; count++) {
      const names = chartMonthNames(monthsFrom("2026-09", count));
      expect(names.length).toBeLessThanOrEqual(MOST_MONTH_NAMES);
      expect(names[names.length - 1].index).toBe(count - 1);
    }
  });

  it("has nothing to name on an empty chart", () => {
    expect(chartMonthNames([])).toEqual([]);
  });
});
