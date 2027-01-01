import { scrubBookingRequests, scrubDays, scrubHost, scrubRooms, tibookReadScrubber } from "../tibookScrub";
import { nightPrice } from "../../shared/generated/util/nightPrice";

// 2026-12-20: TiBook's login is in its public bundle, so whatever it can read,
// every visitor can. These are the reads it keeps, and what is taken out.

const host = {
  id: "h1",
  name: "Anh Tuan",
  phone: "4085550100",
  calendar: "c1",
  doorCode: "1234#",
  airbnbAddress: "1 Main St",
  email: "host@example.com",
  password: "$2b$hash",
  airbnbsync: [{ room: "r1", link: "https://airbnb/ical/secret" }],
  guests: ["g1"],
  cohosts: ["co1"],
  houseRules: "No shoes",
  cancellationFullRefundDays: 7,
};

describe("the host as TiBook gets it", () => {
  it("keeps what TiBook shows", () => {
    expect(scrubHost(host)).toEqual({
      id: "h1",
      name: "Anh Tuan",
      phone: "4085550100",
      calendar: "c1",
      houseRules: "No shoes",
      cancellationFullRefundDays: 7,
    });
  });

  it("never has the door code, the address, the email, the password or the AirBnB links", () => {
    const out: any = scrubHost(host);
    for (const k of ["doorCode", "airbnbAddress", "email", "password", "airbnbsync", "guests", "cohosts"])
      expect(out).not.toHaveProperty(k);
  });

  // An allowlist: a field added to the host later is kept back until it is
  // named here on purpose.
  it("keeps back a field nobody has named", () => {
    expect(scrubHost({ ...host, someNewSecret: "x" })).not.toHaveProperty("someNewSecret");
  });
});

describe("rooms as TiBook gets them", () => {
  it("drops each room's code and its check-in instructions", () => {
    const [room] = scrubRooms([
      { id: "r1", name: "King", price: 80, roomCode: "1224#", checkInInstructions: "Code {{roomCode}}", active: true },
    ]) as any[];
    expect(room).toEqual({ id: "r1", name: "King", price: 80, active: true });
  });

  // 2026-12-31: without the Mon-Thu rate TiBook drew the Fri-Sun one on every
  // night: Queen read $68 on Jan 4, a Monday, and was booked at $85.
  it("keeps the Mon-Thu rate, so TiBook shows the price the night is booked at", () => {
    const [room] = scrubRooms([
      { id: "r1", name: "Queen", price: 68, peakPrice: 85, airbnbPrice: 80, airbnbPeakPrice: 100, airbnbPriceAt: "2026-12-31T22:00:00.000Z", active: true },
    ]) as any[];
    expect(room).toEqual({ id: "r1", name: "Queen", price: 68, peakPrice: 85, active: true });
    expect(nightPrice(room, "2027-01-04").price).toBe(85);
    expect(nightPrice(room, "2027-01-08").price).toBe(68);
  });
});

describe("the calendar as TiBook gets it", () => {
  const day = {
    id: "d1",
    calendar: "c1",
    date: "2026-12-24T00:00:00.000Z",
    isBlocked: false,
    blockedRooms: [{ id: "r2", name: "Queen", price: 70, host: "h1" }],
    bookings: [
      {
        id: "b1",
        price: 75,
        notes: "allergic to cats",
        confirmationCode: "HMABC",
        guest: { id: "g1", name: "Susan", phone: "4085550199", email: "s@example.com" },
        room: { id: "r1", name: "King", roomCode: "1224#", price: 80 },
        duration: 2,
        reserved: true,
      },
    ],
  };

  it("keeps which rooms are taken, held or blocked", () => {
    const [d] = scrubDays([day]) as any[];
    expect(d.blockedRooms).toEqual([{ id: "r2", name: "Queen" }]);
    expect(d.bookings[0].room).toEqual({ id: "r1", name: "King" });
    expect(d.bookings[0].reserved).toBe(true);
    expect(d.bookings[0].duration).toBe(2);
  });

  it("never has the guest, the price, the notes or the codes", () => {
    const text = JSON.stringify(scrubDays([day]));
    for (const secret of ["Susan", "4085550199", "s@example.com", "allergic", "HMABC", "1224#", "75"])
      expect(text).not.toContain(secret);
  });
});

describe("booking requests as TiBook gets them", () => {
  it("keeps the holds TiBook paints as taken, without the guest", () => {
    const [r] = scrubBookingRequests([
      { id: "q1", guestName: "Susan", guestPhone: "4085550199", notes: "late", messagingId: "wx", date: "2026-12-24", room: "r1", duration: 1, status: "reserved" },
    ]) as any[];
    expect(r).toEqual({ id: "q1", date: "2026-12-24", room: "r1", duration: 1, status: "reserved" });
  });
});

describe("what TiBook's login may call", () => {
  it("is the reads TiBook makes", () => {
    expect(tibookReadScrubber("POST", "/host/get/one")).not.toBeNull();
    expect(tibookReadScrubber("POST", "/room/get/host")).not.toBeNull();
    expect(tibookReadScrubber("POST", "/day/get/host")).not.toBeNull();
    expect(tibookReadScrubber("GET", "/day/available-rooms")).not.toBeNull();
    expect(tibookReadScrubber("POST", "/last-minute-deal/list")).not.toBeNull();
  });

  // Each of these answered TiBook's token before, and so every visitor.
  it("is never a change to the house", () => {
    expect(tibookReadScrubber("PUT", "/host/update/doorcode")).toBeNull();
    expect(tibookReadScrubber("POST", "/room/delete")).toBeNull();
    expect(tibookReadScrubber("POST", "/day/update/unbook/guest")).toBeNull();
    expect(tibookReadScrubber("POST", "/guest/get")).toBeNull();
    expect(tibookReadScrubber("POST", "/host/get")).toBeNull();
  });

  it("is the same read with a trailing slash, and not with another method", () => {
    expect(tibookReadScrubber("POST", "/host/get/one/")).not.toBeNull();
    expect(tibookReadScrubber("GET", "/host/get/one")).toBeNull();
  });
});
