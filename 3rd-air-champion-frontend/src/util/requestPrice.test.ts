import { describe, expect, it } from "vitest";
import { requestPrice } from "./requestPrice";

// Host, 2027-01-01, on a request the list showed at $55 and the guest was told
// $64: "Yes, fix the list".
describe("what an unanswered request will cost", () => {
  // $55 Fri-Sun, $64 Mon-Thu.
  const cozy = { price: 55, peakPrice: 64 };
  const none = () => undefined;
  const ask = (o: object) => requestPrice({ room: cozy, start: "2027-02-11", nights: 1, setOn: none, ...o });

  it("prices a Thursday at the Mon-Thu rate and a Friday at the Fri-Sun one", () => {
    expect(ask({})).toBe(64);
    expect(ask({ start: "2027-02-12" })).toBe(55);
    // Thu, Fri, Sat, Sun, Mon.
    expect(ask({ nights: 5 })).toBe(64 + 55 * 3 + 64);
  });

  it("takes the price the host set on a night", () => {
    expect(ask({ nights: 2, setOn: (n: string) => (n === "2027-02-12" ? 90 : undefined) })).toBe(64 + 90);
  });

  it("charges a guest's own rate on every night, and $0 stays $0", () => {
    expect(ask({ nights: 2, ownRate: 50 })).toBe(100);
    expect(ask({ nights: 2, ownRate: 0 })).toBe(0);
  });

  it("takes loyalty off every night that is not a deal", () => {
    expect(ask({ nights: 2, ownRate: 50, loyaltyPerNight: 5 })).toBe(90);
    expect(ask({ nights: 2, ownRate: 50, loyaltyPerNight: 5, setOn: (n: string) => (n === "2027-02-11" ? 40 : undefined) })).toBe(40 + 45);
  });

  it("costs nothing for a wish-list request or a room that is gone", () => {
    expect(ask({ nights: 0 })).toBe(0);
    expect(ask({ room: {} })).toBe(0);
  });
});
