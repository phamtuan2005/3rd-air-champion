import { dayWithYear, endOfHouseDay, stayCancellation, stayPrice } from "../stayTerms";

// The numbers an assistant compares TT House by (Anh-Tuan, 2026-12-17): a
// price per night and for the stay, and the cancellation deadline as a date
// and an exact moment. If one of these moves, the connector, the public API
// and the room pages all quote guests something new.

const HOST = { cancellationFullRefundDays: 7, cancellationHalfRefundDays: 3 };

describe("the cancellation deadline for a stay", () => {
  it("is a date, counted back from check-in, ending at midnight in Pacific time", () => {
    const c = stayCancellation(HOST, "2027-01-31", "2027-01-01")!;
    expect(c.full_refund_until).toBe("2027-01-24");
    expect(c.full_refund_until_time).toBe("2027-01-24T23:59:59-08:00");
    expect(c.half_refund_until).toBe("2027-01-28");
    expect(c.refund_if_cancelled_today).toBe("full");
    expect(c.time_zone).toBe("America/Los_Angeles");
    expect(c.in_words).toBe(
      "Free cancellation until 11:59 PM Pacific time on Sun, Jan 24, 2027. After that, cancelling by 11:59 PM on Thu, Jan 28, 2027 costs 50% of the stay, and later the full price.",
    );
  });

  it("knows summer time", () => {
    expect(endOfHouseDay("2027-07-04")).toBe("2027-07-04T23:59:59-07:00");
  });

  it("says what cancelling today would get, once a deadline has passed", () => {
    expect(stayCancellation(HOST, "2027-01-31", "2027-01-26")!.refund_if_cancelled_today).toBe("half");
    const late = stayCancellation(HOST, "2027-01-31", "2027-01-30")!;
    expect(late.refund_if_cancelled_today).toBe("none");
    expect(late.in_words).toContain("would not be refunded");
  });

  it("gives no deadline when the host has not set a policy, rather than a made-up one", () => {
    expect(stayCancellation({ cancellationFullRefundDays: null, cancellationHalfRefundDays: 3 }, "2027-01-31", "2027-01-01")).toBeNull();
  });

  it("writes dates with the year, since a stay can be a year out", () => {
    expect(dayWithYear("2027-01-24")).toBe("Sun, Jan 24, 2027");
  });
});

describe("the price of a stay", () => {
  // The room's own rate since 2026-12-31 (booking is instant at it); a $10
  // range before. min and max stay in the shape for callers built on it.
  it("is the room's rate, per night and for the whole stay", () => {
    expect(stayPrice(55, 3)).toMatchObject({
      currency: "USD",
      per_night: { min: 55, max: 55 },
      whole_stay: { min: 165, max: 165, nights: 3 },
    });
  });

  it("is not given for a room with no rate", () => {
    expect(stayPrice(0, 2)).toBeNull();
  });

  // TiBook priced Chill at its $55 deal tonight; this said $60–$70 (2026-12-18).
  it("charges a last-minute deal night at the deal, as TiBook does for a guest with no rate", () => {
    const deals = [{ night: "2026-12-18", price: 55 }];
    expect(stayPrice(60, ["2026-12-18"], deals)).toMatchObject({
      per_night: { min: 55, max: 55 },
      whole_stay: { min: 55, max: 55, nights: 1 },
      last_minute_deals: deals,
      usual_per_night: { min: 60, max: 60 },
      exact: true,
    });
    expect(stayPrice(60, ["2026-12-18", "2026-12-19"], deals)).toMatchObject({
      per_night: { min: 55, max: 60 },
      whole_stay: { min: 115, max: 115, nights: 2 },
      exact: false,
    });
  });

  it("leaves a stay with no deal nights at the room's rate", () => {
    expect(stayPrice(60, ["2026-12-25"], [{ night: "2026-12-18", price: 55 }])).toEqual(stayPrice(60, 1));
  });

  it("prices a room with no rate only when every night is a deal", () => {
    const deals = [{ night: "2026-12-18", price: 55 }];
    expect(stayPrice(0, ["2026-12-18"], deals)).toMatchObject({ whole_stay: { min: 55, max: 55 }, usual_per_night: null });
    expect(stayPrice(0, ["2026-12-18", "2026-12-19"], deals)).toBeNull();
  });
});
