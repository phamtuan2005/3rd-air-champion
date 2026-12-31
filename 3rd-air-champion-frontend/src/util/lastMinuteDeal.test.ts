import { describe, expect, it } from "vitest";
import { dealPercentOff, dealTagFor, dealsByKey, dealKey, houseTodayKey, parseDealPrice, suggestDealPrice, Deal } from "./lastMinuteDeal";

// A last-minute price: what the To Do suggests, what it accepts, and what
// TiBook puts on a room's card.

const TODAY = "2026-12-11";

describe("the suggested price", () => {
  it("starts ten dollars under the room's rate", () => {
    expect(suggestDealPrice(75)).toBe(65);
    expect(suggestDealPrice(54.9)).toBe(45);
  });

  it("never goes below a dollar, and has nothing for a room with no rate", () => {
    expect(suggestDealPrice(8)).toBe(1);
    expect(suggestDealPrice(0)).toBeNull();
    expect(suggestDealPrice(undefined)).toBeNull();
  });
});

describe("a typed price", () => {
  it("takes whole dollars, with or without the sign", () => {
    expect(parseDealPrice("59")).toBe(59);
    expect(parseDealPrice(" $59 ")).toBe(59);
  });

  it("refuses $0, cents and words", () => {
    expect(parseDealPrice("0")).toBeNull();
    expect(parseDealPrice("59.50")).toBeNull();
    expect(parseDealPrice("cheap")).toBeNull();
    expect(parseDealPrice("")).toBeNull();
  });
});

describe("the tag on a TiBook room card", () => {
  const deals: Deal[] = [
    { room: "king", night: "2026-12-13", price: 55 },
    { room: "king", night: TODAY, price: 59 },
    { room: "queen", night: "2026-12-12", price: 50 },
  ];

  it("shows the room's soonest deal", () => {
    expect(dealTagFor(deals, "king", TODAY)).toEqual({ when: "tonight", date: "12/11", price: 59, night: "2026-12-11" });
    expect(dealTagFor(deals, "queen", TODAY)).toEqual({ when: "tomorrow", date: "12/12", price: 50, night: "2026-12-12" });
    expect(dealTagFor(deals, "cozy", TODAY)).toBeNull();
  });

  it("names a later night by its date", () => {
    expect(dealTagFor([{ room: "king", night: "2026-12-13", price: 55 }], "king", TODAY)).toEqual({ when: "later", date: "12/13", price: 55, night: "2026-12-13" });
  });

  it("leaves out a night already gone, on a page left open overnight", () => {
    expect(dealTagFor(deals, "king", "2026-12-12")).toEqual({ when: "tomorrow", date: "12/13", price: 55, night: "2026-12-13" });
  });

  it("is not shown to a guest whose own rate is already as low", () => {
    expect(dealTagFor(deals, "king", TODAY, 55)).toBeNull();
    expect(dealTagFor(deals, "king", TODAY, 60)).toEqual({ when: "tonight", date: "12/11", price: 59, night: "2026-12-11" });
  });
});

// "Larger than 10% needs to be shown", "Below than that hide" (host, 2026-12-29).
describe("the percent off beside a deal", () => {
  it("shows when the deal is more than 10% under what the guest would pay", () => {
    expect(dealPercentOff(55, 70)).toBe(21);
    expect(dealPercentOff(80, 100)).toBe(20);
  });

  it("is hidden at 10% and below", () => {
    expect(dealPercentOff(90, 100)).toBeNull();
    expect(dealPercentOff(63, 70)).toBeNull();
    expect(dealPercentOff(55, 60)).toBeNull();
  });

  it("rounds down, and asks for more than 10% before rounding", () => {
    expect(dealPercentOff(50, 56)).toBe(10); // 10.7%
    expect(dealPercentOff(51, 75)).toBe(32);
    expect(dealPercentOff(45, 54.9)).toBe(18); // 18.03%
  });

  it("says nothing where there is no price to measure from, or no saving", () => {
    expect(dealPercentOff(55, 0)).toBeNull();
    expect(dealPercentOff(55, null)).toBeNull();
    expect(dealPercentOff(55, undefined)).toBeNull();
    expect(dealPercentOff(55, 50)).toBeNull();
  });
});

it("finds a deal by room and night", () => {
  const map = dealsByKey([{ room: "king", night: TODAY, price: 59 }]);
  expect(map.get(dealKey("king", TODAY))?.price).toBe(59);
  expect(map.get(dealKey("king", "2026-12-12"))).toBeUndefined();
});

describe("the house's today", () => {
  it("is the house's day, not the guest's", () => {
    // 6pm Pacific on Dec 11 is already Dec 12 in Hanoi and in UTC.
    expect(houseTodayKey(new Date("2026-12-12T02:00:00Z"))).toBe("2026-12-11");
    expect(houseTodayKey(new Date("2026-12-12T09:00:00Z"))).toBe("2026-12-12");
  });
});
