import { dealNights, dealNote, validDealPrice } from "../lastMinuteDeal";

// The rules a last-minute price lives by, apart from the database.

describe("the nights a deal can go on", () => {
  it("is tonight and the next two nights", () => {
    expect(dealNights("2026-12-11")).toEqual(["2026-12-11", "2026-12-12", "2026-12-13"]);
  });

  it("runs across a month's end", () => {
    expect(dealNights("2026-12-31")).toEqual(["2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});

describe("a deal's price", () => {
  it("is whole dollars", () => {
    expect(validDealPrice(59)).toBe(59);
    expect(validDealPrice("59")).toBe(59);
    expect(validDealPrice(59.5)).toBeNull();
  });

  it("is never $0, which TiBook shows as family with no charge", () => {
    expect(validDealPrice(0)).toBeNull();
    expect(validDealPrice(-10)).toBeNull();
  });

  it("refuses nonsense", () => {
    expect(validDealPrice("cheap")).toBeNull();
    expect(validDealPrice(undefined)).toBeNull();
    expect(validDealPrice(1_000_000)).toBeNull();
  });
});

it("tells the host on the request what was offered", () => {
  expect(dealNote(59, "2026-12-11")).toBe("Last-minute deal: $59 for the night of 2026-12-11");
});
