import { describe, expect, it } from "vitest";
import { creditAmountText, creditToShow } from "./guestCreditDisplay";

describe("creditToShow", () => {
  it("shows what the guest is owed", () => {
    expect(creditToShow(25)).toBe(25);
    expect(creditToShow(12.5)).toBe(12.5);
  });

  it("rounds to the cent", () => {
    expect(creditToShow(10.006)).toBe(10.01);
    expect(creditToShow(33.333333)).toBe(33.33);
  });

  // No ribbon rather than "$0" for a guest whose credit is used up, and never a
  // "$NaN" from an older backend that does not send creditLeft at all.
  it("shows nothing for no credit, used-up credit or a value it cannot read", () => {
    expect(creditToShow(0)).toBe(0);
    expect(creditToShow(-5)).toBe(0);
    expect(creditToShow(0.004)).toBe(0);
    expect(creditToShow(undefined)).toBe(0);
    expect(creditToShow(null)).toBe(0);
    expect(creditToShow("abc")).toBe(0);
    expect(creditToShow(NaN)).toBe(0);
    expect(creditToShow(Infinity)).toBe(0);
  });

  it("reads a number sent as a string", () => {
    expect(creditToShow("40")).toBe(40);
  });
});

describe("creditAmountText", () => {
  it("prints whole dollars without cents", () => {
    expect(creditAmountText(25)).toBe("25");
  });

  it("prints cents with two places", () => {
    expect(creditAmountText(12.5)).toBe("12.50");
    expect(creditAmountText(7.05)).toBe("7.05");
  });
});
