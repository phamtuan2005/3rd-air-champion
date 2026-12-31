import { describe, expect, it } from "vitest";
import { emptyNightPrice } from "./calendarNightPrice";
import { dealKey } from "./lastMinuteDeal";

// 2027-01-07 is a Thursday (busy), 2027-01-08 a Friday (quiet).
const THU = "2027-01-07";
const FRI = "2027-01-08";
const TODAY = "2027-01-05";
const king = { id: "king", price: 84, peakPrice: 90 };

describe("the price in an open night on TiMag's calendar", () => {
  it("is the room's TiBook price that night, by weekday", () => {
    expect(emptyNightPrice(king, THU, TODAY)).toBe(90);
    expect(emptyNightPrice(king, FRI, TODAY)).toBe(84);
  });

  it("is one price every night when the room has no Mon–Thu price", () => {
    expect(emptyNightPrice({ id: "cozy", price: 55, peakPrice: null }, THU, TODAY)).toBe(55);
  });

  it("is the last-minute deal when one is set on that room and night", () => {
    const deals = new Map([[dealKey("king", THU), { room: "king", night: THU, price: 70 }]]);
    expect(emptyNightPrice(king, THU, TODAY, deals)).toBe(70);
    expect(emptyNightPrice(king, FRI, TODAY, deals)).toBe(84);
  });

  it("says nothing for a past night or a room with no rate", () => {
    expect(emptyNightPrice(king, "2027-01-04", TODAY)).toBeNull();
    expect(emptyNightPrice({ id: "x", price: 0 }, THU, TODAY)).toBeNull();
    expect(emptyNightPrice(king, TODAY, TODAY)).toBe(90); // tonight (a Tuesday) is still for sale
  });
});
