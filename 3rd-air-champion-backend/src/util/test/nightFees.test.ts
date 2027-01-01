import { nightFees } from "../nightFees";

// 2027-01-04 is a Monday, 2027-01-09 a Saturday.
const room = { price: 68, peakPrice: 85 };
const of = (over: Partial<Parameters<typeof nightFees>[0]>) =>
  nightFees({ room, nights: ["2027-01-04"], setOn: new Map(), ownRate: null, price: 68, loyaltyPerNight: 0, ...over });
const set = (night: string, price: number) => new Map([[night, price]]);

describe("what a stay's nights cost beyond its one price", () => {
  // TiBook showed $75 on that Monday and the booking came to $68: the deal was
  // worked out as money off the stamped rate, less than nothing, and dropped.
  it("charges a deal that sits between the two rates", () => {
    expect(of({ setOn: set("2027-01-04", 75) }).fees).toEqual([{ label: "Nights at a set price", amount: 7 }]);
  });

  it("takes a deal under the stamped rate off", () => {
    expect(of({ setOn: set("2027-01-04", 60) }).fees).toEqual([{ label: "Last-minute deal", amount: -8 }]);
  });

  it("does not let one kind of night hide another", () => {
    const fees = of({
      nights: ["2027-01-04", "2027-01-09"],
      setOn: new Map([["2027-01-04", 75], ["2027-01-09", 60]]),
    }).fees;
    expect(fees).toEqual([{ label: "Nights at a set price", amount: 7 }, { label: "Last-minute deal", amount: -8 }]);
  });

  it("leaves family's $0 alone", () => {
    expect(of({ setOn: set("2027-01-04", 60), ownRate: 0, price: 0, loyaltyPerNight: 5 }).fees).toEqual([]);
  });

  it("keeps a loyalty guest on what they normally pay when the deal is above it", () => {
    // $60 less $5 is $55, under the $57 set on the night.
    const out = of({ setOn: set("2027-01-04", 57), ownRate: 60, price: 60, loyaltyPerNight: 5 });
    expect(out).toEqual({ fees: [], loyalty: { label: "Loyalty discount", amount: -5 } });
  });
});
