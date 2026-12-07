import { describe, expect, it } from "vitest";
import { nightsOf, refundAmount, refundPercent, refundTier, takenNights } from "./stayChange";

// TiBook tells a guest what cancelling would mean for THEIR stay. Getting a
// tier wrong tells somebody they get money back when they do not, or the
// reverse — and the host has to honour whichever the page said.
describe("what cancelling today would refund", () => {
  // The policy reads: full from 14 days, half from 7 to 13, none inside 7.
  it("gives the full refund on exactly the full-refund day", () => {
    expect(refundTier("2027-03-15", "2027-03-01", 14, 7)).toEqual({ tier: "full", daysBefore: 14 });
  });

  it("drops to half the day after", () => {
    expect(refundTier("2027-03-15", "2027-03-02", 14, 7).tier).toBe("half");
    expect(refundTier("2027-03-15", "2027-03-08", 14, 7).tier).toBe("half");
  });

  it("gives none inside the last days, check-in day included", () => {
    expect(refundTier("2027-03-15", "2027-03-09", 14, 7).tier).toBe("none");
    expect(refundTier("2027-03-15", "2027-03-15", 14, 7)).toEqual({ tier: "none", daysBefore: 0 });
  });

  // Counted by calendar day, not by 24-hour periods: a guest checking at
  // 11pm is still that day's guest.
  it("counts across a month end and a DST change by calendar days", () => {
    expect(refundTier("2027-03-15", "2027-02-26", 14, 7).daysBefore).toBe(17);
    expect(refundTier("2027-11-08", "2027-10-25", 14, 7).daysBefore).toBe(14);
  });
});

describe("whether the guest's room is free on the new dates", () => {
  const takenOn = (...nights: string[]) => (n: string) => !nights.includes(n);

  it("lists every night of the new stay", () => {
    expect(nightsOf("2027-02-27", 3)).toEqual(["2027-02-27", "2027-02-28", "2027-03-01"]);
  });

  // Moving a stay one night later overlaps itself. Its own nights are booked
  // on the calendar — under this guest — and must not read as taken.
  it("does not count the stay's own nights as taken", () => {
    const calendar = takenOn("2027-03-01", "2027-03-02", "2027-03-03");
    expect(takenNights("2027-03-02", 3, "2027-03-01", 3, calendar)).toEqual([]);
  });

  it("names the nights someone else has", () => {
    const calendar = takenOn("2027-03-01", "2027-03-02", "2027-03-05");
    expect(takenNights("2027-03-02", 4, "2027-03-01", 2, calendar)).toEqual(["2027-03-05"]);
  });
});

// The guest is shown the sum, not just the tier (host, 2026-12-07).
describe("refundAmount", () => {
  it("works out each tier in dollars and cents", () => {
    expect(refundAmount(300, "full")).toBe(300);
    expect(refundAmount(305, "half")).toBe(152.5);
    expect(refundAmount(99.99, "half")).toBe(50);
    expect(refundAmount(300, "none")).toBe(0);
    expect(refundPercent("half")).toBe(50);
  });
});
