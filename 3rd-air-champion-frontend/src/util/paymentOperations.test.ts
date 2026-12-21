import { describe, expect, it } from "vitest";
import { PaymentGuest, dollars, leftToPay } from "./paymentOperations";

const jane: PaymentGuest = {
  id: "a", name: "Jane Roe", hasPhone: true, partPaid: 20.1,
  stays: [
    { id: "1", room: "King", start: "2027-01-10", nights: 1, owed: 70.3 },
    { id: "2", room: "King", start: "2027-01-12", nights: 1, owed: 50 },
  ],
};

describe("what a payment leaves to pay", () => {
  it("counts the ticked stays and what they paid before, to the cent", () => {
    expect(leftToPay({ amount: 50.2 }, jane, ["1"])).toBe(0);
    expect(leftToPay({ amount: 50.2 }, jane, ["1", "2"])).toBe(50);
    expect(leftToPay({ amount: 60.2 }, jane, ["1"])).toBe(-10);
  });
  it("writes whole dollars plainly", () => {
    expect([dollars(75), dollars(75.5)]).toEqual(["$75", "$75.50"]);
  });
});
