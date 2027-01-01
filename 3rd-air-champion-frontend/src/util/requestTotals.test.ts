import { describe, expect, it } from "vitest";
import { requestTotals } from "./requestTotals";
import { bookingType } from "./types/bookingType";
import { dayType } from "./types/dayType";
import { guestType } from "./types/guestType";
import { roomType } from "./types/roomType";

// The money on a card in TiMag's Requests list is what the guest is charged.
const cozy = { id: "cozy", name: "Cozy", price: 55, peakPrice: 64 } as unknown as roomType;
const queen = { id: "queen", name: "Queen", price: 70, peakPrice: null } as unknown as roomType;
const PHONE = "(408) 555-0101";
const weekday = (amount: number) => ({ label: "Mon–Thu nights", amount });

const booked = (o: Partial<bookingType>) =>
  ({ guest: { phone: PHONE }, room: cozy, price: 55, duration: 1, startDate: "2027-02-11", fees: [], ...o }) as unknown as bookingType;
const calendar = (days: Record<string, bookingType[]>) =>
  new Map(Object.entries(days).map(([k, bookings]) => [k, { bookings } as unknown as dayType]));
const ask = (o: object = {}) => ({ guestPhone: "4085550101", date: "2027-02-11T00:00:00.000Z", room: "cozy", duration: 1, status: "confirmed", ...o });
const totals = (group: ReturnType<typeof ask>[], monthMap = calendar({}), guest?: object, setPrice: (r: string, n: string) => number | undefined = () => undefined) =>
  requestTotals(group, { getRoom: (id) => [cozy, queen].find((r) => r.id === id), getGuest: () => guest as guestType | undefined, monthMap, setPrice });

describe("an accepted request", () => {
  it("reads its booking, the Mon-Thu part included: $64, not $55", () => {
    expect(totals([ask()], calendar({ "2027-02-11": [booked({ fees: [weekday(9)] })] }))).toEqual({ nights: 1, revenue: 64 });
  });

  it("keeps the price booked, whatever the rates are today", () => {
    const map = calendar({ "2027-02-11": [booked({ price: 48, duration: 3, fees: [weekday(9), { label: "Parking", amount: 20 }, { label: "Loyalty discount", amount: -15 }] })] });
    expect(totals([ask({ duration: 3 })], map, { pricing: [{ room: "cozy", price: 60 }] })).toEqual({ nights: 3, revenue: 48 * 3 + 9 + 20 - 15 });
  });

  it("follows the guest to the room they were moved to", () => {
    expect(totals([ask()], calendar({ "2027-02-11": [booked({ room: queen, price: 70 })] })).revenue).toBe(70);
  });

  it("reads this guest's booking, not another's that night", () => {
    const other = booked({ guest: { phone: "4085550199" } as guestType, price: 99 });
    expect(totals([ask()], calendar({ "2027-02-11": [other, booked({ fees: [weekday(9)] })] })).revenue).toBe(64);
  });

  it("is left out when its booking is gone", () => {
    const map = calendar({ "2027-02-11": [booked({ fees: [weekday(9)] })] });
    expect(totals([ask(), ask({ date: "2027-02-20" })], map)).toEqual({ nights: 1, revenue: 64 });
  });
});

describe("a card with several stays", () => {
  it("adds them up", () => {
    const map = calendar({
      "2027-02-11": [booked({ fees: [weekday(9)] })],
      "2027-02-20": [booked({ startDate: "2027-02-20", duration: 2, room: queen, price: 70 })],
    });
    expect(totals([ask(), ask({ date: "2027-02-20", room: "queen", duration: 2 })], map)).toEqual({ nights: 3, revenue: 204 });
  });

  it("counts two requests booked as one stay once", () => {
    const stay = booked({ duration: 2, fees: [weekday(9)] });
    expect(totals([ask(), ask({ date: "2027-02-12" })], calendar({ "2027-02-11": [stay], "2027-02-12": [stay] }))).toEqual({ nights: 2, revenue: 119 });
  });
});

describe("a request with no booking", () => {
  it("is priced as booking it would price it", () => {
    for (const status of ["pending", "cancelled", "expired"]) {
      expect(totals([ask({ status, duration: 2 })])).toEqual({ nights: 2, revenue: 64 + 55 });
    }
  });

  it("uses the host's price for a night, and the guest's own rate and loyalty", () => {
    expect(totals([ask({ status: "pending" })], undefined, undefined, (r, n) => (r === "cozy" && n === "2027-02-11" ? 80 : undefined)).revenue).toBe(80);
    expect(totals([ask({ status: "pending", duration: 2 })], undefined, { pricing: [{ room: "cozy", price: 50 }], loyaltyDiscountPerNight: 5 }).revenue).toBe(90);
  });
});
