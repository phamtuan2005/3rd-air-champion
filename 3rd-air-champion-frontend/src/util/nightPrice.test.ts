import { describe, expect, it } from "vitest";
import { nightPrice } from "./nightPrice";

// One rule for what a night costs once the host can set a price on any night,
// higher or lower (host, 2026-12-31: "when click on a day, if the room is still
// available, we should be able to set the price for it"; "Any price on any night").
describe("a night's price with a price the host set", () => {
  // $60 Fri-Sun, $70 Mon-Thu.
  const room = { id: "cozy", price: 60, peakPrice: 70 };
  const tue = "2027-01-05";
  const sat = "2027-01-09";

  it("is the room's rate that night with nothing set", () => {
    expect(nightPrice(room, tue)).toEqual({ price: 70, rate: 70, deal: false, raised: false });
    expect(nightPrice(room, sat).price).toBe(60);
  });

  it("replaces the rate for a guest without their own, lower as a deal", () => {
    expect(nightPrice(room, sat, 45)).toEqual({ price: 45, rate: 45, deal: true, raised: false });
  });

  it("replaces the rate for a guest without their own, higher as no deal", () => {
    expect(nightPrice(room, sat, 90)).toEqual({ price: 90, rate: 90, deal: false, raised: true });
  });

  it("never raises a guest's own agreed rate", () => {
    expect(nightPrice(room, sat, 90, 50)).toEqual({ price: 50, rate: 50, deal: false, raised: false });
  });

  it("lowers a guest's own rate when the set price is lower", () => {
    expect(nightPrice(room, sat, 40, 50)).toEqual({ price: 40, rate: 40, deal: true, raised: false });
  });

  it("keeps family at $0, whatever is set", () => {
    expect(nightPrice(room, sat, 45, 0).price).toBe(0);
    expect(nightPrice(room, sat, 90, 0).price).toBe(0);
  });

  it("takes loyalty off the usual price, and off a raised one", () => {
    expect(nightPrice(room, sat, undefined, 50, 5).price).toBe(45);
    expect(nightPrice(room, sat, 90, null, 5).price).toBe(85);
  });

  it("ignores a set price that is no price", () => {
    expect(nightPrice(room, sat, 0).price).toBe(60);
    expect(nightPrice(room, sat, Number.NaN).price).toBe(60);
  });
});
