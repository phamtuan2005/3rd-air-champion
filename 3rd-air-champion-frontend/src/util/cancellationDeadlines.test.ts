import { describe, expect, it } from "vitest";
import { cancellationDeadlineLines, cancellationDeadlines, shiftDayKey } from "./cancellationPolicy";
import { refundTier } from "./stayChange";

// The cancellation deadline as a date (Anh-Tuan, 2026-12-17: "clear
// cancellation deadline"), so a guest's assistant has a date to compare with
// an Airbnb listing instead of a rule to count back from. The promise pinned
// here: the date agrees with the refund the guest actually gets (refundTier,
// which the Change or cancel sheet uses), on every day around each boundary.

describe("the cancellation deadline", () => {
  it("counts back across a month and a year end by calendar day", () => {
    expect(shiftDayKey("2027-01-03", -7)).toBe("2026-12-27");
    expect(shiftDayKey("2028-03-01", -1)).toBe("2028-02-29");
    expect(cancellationDeadlines("2027-01-03", "2026-12-01", 7, 3)).toEqual({
      fullRefundUntil: "2026-12-27",
      halfRefundUntil: "2026-12-31",
      today: "full",
    });
  });

  it("agrees with the refund the guest would get, on every day before check-in", () => {
    for (let back = 15; back >= -1; back--) {
      const today = shiftDayKey("2027-01-10", -back);
      const tier = refundTier("2027-01-10", today, 7, 3).tier;
      expect(cancellationDeadlines("2027-01-10", today, 7, 3).today).toBe(tier);
    }
  });

  it("has no half tier when the policy has none", () => {
    expect(cancellationDeadlines("2027-01-10", "2027-01-01", 7, 7).halfRefundUntil).toBeNull();
    expect(cancellationDeadlines("2027-01-10", "2027-01-05", 7, 7).today).toBe("none");
  });
});

describe("the deadline in words", () => {
  const date = (k: string) => `<${k}>`;

  it("names the date free cancellation ends, in the house's time, and what follows", () => {
    const lines = cancellationDeadlineLines(cancellationDeadlines("2027-01-10", "2026-12-20", 7, 3), 3, date);
    expect(lines).toEqual([
      "Free cancellation until 11:59 PM Pacific time on <2027-01-03>.",
      "After that, cancelling by 11:59 PM on <2027-01-07> costs 50% of the stay, and later the full price.",
    ]);
  });

  it("says only the tiers still ahead", () => {
    expect(cancellationDeadlineLines(cancellationDeadlines("2027-01-10", "2027-01-05", 7, 3), 3, date)).toEqual([
      "Cancelling by 11:59 PM Pacific time on <2027-01-07> costs 50% of the stay, and later the full price.",
    ]);
    expect(cancellationDeadlineLines(cancellationDeadlines("2027-01-10", "2027-01-09", 7, 3), 3, date)).toEqual([
      "This stay starts in under 3 days, so cancelling it now would not be refunded.",
    ]);
  });
});
