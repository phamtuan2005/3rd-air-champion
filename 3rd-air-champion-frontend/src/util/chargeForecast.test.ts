import { describe, it, expect } from "vitest";
import { chargePattern, projectedMonthCharges } from "./chargeForecast";

const c = (date: string, amount: number) => ({ date, amount });

describe("chargePattern", () => {
  it("averages the whole months before this one", () => {
    const p = chargePattern([c("2026-09-10", 100), c("2026-10-05", 128), c("2026-11-02", 496)], "2026-11");
    // Sep + Oct only: November is not over yet.
    expect(p).toEqual({ perMonth: 114, months: 2 });
  });

  it("does not reach back before the first charge ever kept", () => {
    // Records began in August; June and July read $0 only because there was
    // nowhere to write a charge, so they must not dilute the average.
    const p = chargePattern([c("2026-08-24", 55), c("2026-10-01", 125)], "2026-11");
    expect(p.months).toBe(3);
    expect(p.perMonth).toBe(60);
  });

  it("counts a month with no charges in it as $0", () => {
    const p = chargePattern([c("2026-04-01", 600)], "2026-11");
    // Six months back is May; April falls outside the window entirely.
    expect(p).toEqual({ perMonth: 0, months: 6 });
  });

  it("expects nothing before there is any history", () => {
    expect(chargePattern([], "2026-11")).toEqual({ perMonth: 0, months: 0 });
    expect(chargePattern([c("2026-11-02", 496)], "2026-11")).toEqual({ perMonth: 0, months: 0 });
  });
});

describe("projectedMonthCharges", () => {
  const pattern = { perMonth: 300, months: 3 };

  it("a month that is over keeps what was charged", () => {
    expect(projectedMonthCharges(128, pattern, "2026-10", "2026-11-29")).toBe(128);
  });

  it("this month adds the pattern only for the days still to come", () => {
    // Nov 29 and 30 are left: 2/30 of $300 = $20.
    expect(projectedMonthCharges(496, pattern, "2026-11", "2026-11-29")).toBe(516);
  });

  it("a month ahead expects the pattern, or more if already recorded", () => {
    expect(projectedMonthCharges(0, pattern, "2026-12", "2026-11-29")).toBe(300);
    expect(projectedMonthCharges(450, pattern, "2026-12", "2026-11-29")).toBe(450);
  });
});
