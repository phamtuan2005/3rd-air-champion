import { describe, expect, it } from "vitest";
import { stayPriceWithDeals } from "./lastMinuteDeal";
import { usualNightly } from "./loyaltyDiscount";

// Chill at $55 on Thursday and Friday (host, 2026-12-16), which TiBook's
// estimate ignored: every night was priced at the guest's own rate.
const deals = [
  { room: "chill", night: "2026-12-17", price: 55 },
  { room: "chill", night: "2026-12-18", price: 55 },
];

describe("a stay's price with last-minute deals", () => {
  it("charges the deal on its nights and the guest's rate on the rest", () => {
    expect(stayPriceWithDeals(deals, "chill", "2026-12-17", 3, 75)).toEqual({ total: 55 + 55 + 75, dealNights: 2 });
  });

  it("keeps the guest's rate where it is already under the deal", () => {
    expect(stayPriceWithDeals(deals, "chill", "2026-12-17", 2, 50)).toEqual({ total: 100, dealNights: 0 });
  });

  // AnhTuan, 2026-12-29: a guest on $60 less $5 loyalty normally pays $55.
  it("gives a loyalty guest the lower of the deal and what they normally pay", () => {
    const usual = usualNightly(60, 5);
    const at = (price: number) => stayPriceWithDeals([{ room: "chill", night: "2026-12-17", price }], "chill", "2026-12-17", 2, usual);
    expect(at(57)).toEqual({ total: 110, dealNights: 0 });
    expect(at(55)).toEqual({ total: 110, dealNights: 0 });
    expect(at(50)).toEqual({ total: 105, dealNights: 1 });
  });

  it("only uses the deal of the room asked for", () => {
    expect(stayPriceWithDeals(deals, "king", "2026-12-17", 2, 80)).toEqual({ total: 160, dealNights: 0 });
  });

  it("gives a guest with no rate a price when every night is a deal", () => {
    expect(stayPriceWithDeals(deals, "chill", "2026-12-17", 2, null)).toEqual({ total: 110, dealNights: 2 });
  });

  it("gives a guest with no rate no total when a night has no deal", () => {
    expect(stayPriceWithDeals(deals, "chill", "2026-12-17", 3, null)).toBeNull();
  });

  it("reads a start with a time on it as that day", () => {
    expect(stayPriceWithDeals(deals, "chill", "2026-12-18T00:00:00.000Z", 1, 75)).toEqual({ total: 55, dealNights: 1 });
  });
});

import { dealLines } from "../components/tibook/LastMinuteDealsStrip";

// "Last minute deals for Chill for only tomorrow", for every guest — a
// returning one only where their own rate is above the deal (host, 2026-12-16).
describe("the last-minute deals strip", () => {
  // Priced, because since 2026-12-31 a stranger's strip shows only a set price
  // UNDER the room's rate that night; a higher one is just the night's price.
  const rooms = [
    { id: "chill", name: "Chill", price: 70 },
    { id: "king", name: "King", price: 90 },
  ] as never[];
  const all = [...deals, { room: "king", night: "2026-12-18", price: 70 }, { room: "chill", night: "2026-12-15", price: 50 }];

  it("puts a room's nights at one price on one line, soonest first, past nights left out", () => {
    const lines = dealLines(all, rooms, "2026-12-16");
    expect(lines.map((l) => [(l.room as { name: string }).name, l.price, l.nights])).toEqual([
      ["Chill", 55, ["2026-12-17", "2026-12-18"]],
      ["King", 70, ["2026-12-18"]],
    ]);
  });

  it("says the percent off from what this guest would pay, not from one price for everyone", () => {
    const priced = [{ id: "chill", name: "Chill", price: 70 }] as never[];
    const percentAt = (rate: number | null) => dealLines(deals, priced, "2026-12-16", () => rate).map((l) => l.percentOff);
    expect(percentAt(null)).toEqual([21]); // a stranger: $55 under $70
    expect(percentAt(65)).toEqual([15]); // a returning guest on $65
    expect(percentAt(60)).toEqual([null]); // 8%: the deal shows, no percent
  });

  it("shows a returning guest only the deals under their own rate", () => {
    const rate = (room: string) => (room === "chill" ? 55 : 90);
    const lines = dealLines(all, rooms, "2026-12-16", rate);
    expect(lines.map((l) => (l.room as { name: string }).name)).toEqual(["King"]);
  });
});

describe("the strip, once any price can go on any night", () => {
  const rooms = [{ id: "chill", name: "Chill", price: 60 }] as never[];

  it("leaves out a set price above the room's rate: no deal, just the night's price", () => {
    expect(dealLines([{ room: "chill", night: "2026-12-17", price: 80 }], rooms, "2026-12-16")).toEqual([]);
  });

  it("leaves out a lower price set beyond the last-minute nights", () => {
    expect(dealLines([{ room: "chill", night: "2027-01-20", price: 40 }], rooms, "2026-12-16")).toEqual([]);
  });
});
