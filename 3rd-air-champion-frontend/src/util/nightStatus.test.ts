import { describe, expect, it } from "vitest";
import { canWishListNight, cheapestNightPrice, cheapestNightQuote, nightStatus, openNightsIn, roomNightPrice, roomNightQuote } from "./nightStatus";
import { dayType } from "./types/dayType";
import { roomType } from "./types/roomType";
import { bookingType } from "./types/bookingType";

// The one rule the month grid and the day-by-day list both print from. Each
// case below is a way a night once looked free to a guest when it was not.

const today = new Date(2026, 8, 25); // 25 Sep 2026, local midnight
const night = new Date(2026, 8, 27);
const key = "2026-09-27";

const room = (id: string, name: string): roomType =>
  ({ id, name, price: 0, roomCode: "", active: true });
const king = room("k", "King");
const queen = room("q", "Queen");
const chill = room("c", "Chill");
const house = [king, queen, chill];

const day = (over: Partial<dayType> = {}): dayType => ({
  id: key, blockedRooms: [], bookings: [], isBlocked: false, isAirBnB: false,
  date: night, numberOfGuests: 0, ...over,
});
const bookedIn = (r: roomType) => ({ room: r } as bookingType);

describe("what a guest is told about one night", () => {
  it("is free in every room when nothing is on it", () => {
    const s = nightStatus(night, house, new Map(), undefined, today);
    expect(s.status).toBe("available");
    expect(s.freeRooms.map((r) => r.name)).toEqual(["King", "Queen", "Chill"]);
  });

  it("names only the rooms still free when some are booked", () => {
    const s = nightStatus(night, house, new Map([[key, day({ bookings: [bookedIn(king)] })]]), undefined, today);
    expect(s.status).toBe("partial");
    expect(s.roomsLeft).toBe(2);
    expect(s.freeRooms.map((r) => r.name)).toEqual(["Queen", "Chill"]);
  });

  // A hold is an unpaid stay, not a vacancy.
  it("counts a reserved hold as taken", () => {
    const s = nightStatus(night, [queen], new Map(), new Map([[key, new Set(["q"])]]), today);
    expect(s.status).toBe("full");
  });

  // A room can be blocked on a day that is otherwise open.
  it("subtracts a room blocked on its own", () => {
    const s = nightStatus(night, house, new Map([[key, day({ blockedRooms: [chill] })]]), undefined, today);
    expect(s.freeRooms.map((r) => r.name)).toEqual(["King", "Queen"]);
  });

  it("is blocked when the whole day is", () => {
    const s = nightStatus(night, house, new Map([[key, day({ isBlocked: true })]]), undefined, today);
    expect(s.status).toBe("blocked");
    expect(s.freeRooms).toEqual([]);
  });

  it("is past before today, and tonight is not past", () => {
    expect(nightStatus(new Date(2026, 8, 24), house, new Map(), undefined, today).status).toBe("past");
    expect(nightStatus(today, house, new Map(), undefined, today).status).toBe("available");
  });

  // Scoped to one room, the others' bookings are none of this night's business.
  it("only looks at the rooms in scope", () => {
    const s = nightStatus(night, [queen], new Map([[key, day({ bookings: [bookedIn(king)] })]]), undefined, today);
    expect(s.status).toBe("available");
    expect(s.roomsLeft).toBe(1);
  });
});

describe("when a night is offered for the wish list", () => {
  it("offers a night the guest cannot have: sold out or blocked", () => {
    expect(canWishListNight("full", false)).toBe(true);
    expect(canWishListNight("blocked", false)).toBe(true);
  });

  it("never offers a night that is free, partly free or gone", () => {
    expect(canWishListNight("available", false)).toBe(false);
    expect(canWishListNight("partial", false)).toBe(false);
    expect(canWishListNight("past", false)).toBe(false);
  });

  // The guest's own hold makes the night full — it counts as taken — so a
  // held night with the rest of the house booked reads "full". It is theirs,
  // not a wish: a guest saw a ☆ on their own held King nights (2026-12-01).
  it("never offers the guest's own night, though their hold makes it full", () => {
    const s = nightStatus(night, [king], new Map(), new Map([[key, new Set([king.id])]]), today);
    expect(s.status).toBe("full");
    expect(canWishListNight(s.status, true)).toBe(false);
  });
});

// Anh-Tuan, 2026-12-29: /book said "sold out" and "0 nights open" while Dec 30
// had one room left. Both lines now come from the one rule.
describe("while the rooms are still loading", () => {
  it("does not call a night sold out before it knows the rooms", () => {
    const s = nightStatus(night, [], new Map(), undefined, today);
    expect(s.status).toBe("unknown");
    expect(canWishListNight(s.status, false)).toBe(false);
  });

  it("still calls a night gone by gone", () => {
    expect(nightStatus(new Date(2026, 8, 24), [], new Map(), undefined, today).status).toBe("past");
  });
});

describe("how many nights of the month are open", () => {
  const sep = (d: number) => `2026-09-${String(d).padStart(2, "0")}`;
  const full = day({ bookings: house.map(bookedIn) });

  it("counts exactly the nights the grid offers", () => {
    // Today is the 25th: 25 to 30 are left, the 26th and 28th are full.
    const map = new Map([[sep(26), full], [sep(28), full]]);
    expect(openNightsIn(today, house, map, undefined, today)).toBe(4);
  });

  it("leaves out nights gone by, even ones with a room free", () => {
    const map = new Map([[sep(3), day({ bookings: [bookedIn(king)] })], ...[25, 26, 27, 28, 29].map((d) => [sep(d), full] as [string, dayType])]);
    expect(openNightsIn(today, house, map, undefined, today)).toBe(1);
  });

  it("counts a held room as taken", () => {
    const held = new Map([25, 26, 27, 28, 29].map((d) => [sep(d), new Set(["k"])] as [string, Set<string>]));
    expect(openNightsIn(today, [king], new Map(), held, today)).toBe(1);
  });
});

// One price under each night on TiBook's calendar: the cheapest free room
// (host, 2026-12-31: "we would show the price on our calendar", "Not on each room").
describe("the price under a night on the calendar", () => {
  const room = (id: string, price: number, peakPrice: number | null = null) =>
    ({ id, name: id, price, peakPrice, roomCode: id, active: true }) as roomType;
  const rooms = [room("king", 90, 100), room("cozy", 60, 70)];

  it("is the cheapest free room's rate that night, its busy rate Mon-Thu", () => {
    expect(cheapestNightPrice(rooms, "2027-01-05")).toBe(70); // a Tuesday
    expect(cheapestNightPrice(rooms, "2027-01-09")).toBe(60); // a Saturday
  });

  it("is the guest's own rate, less loyalty, where they have one", () => {
    expect(cheapestNightPrice(rooms, "2027-01-05", new Map([["king", 65]]), 5)).toBe(60);
    expect(cheapestNightPrice(rooms, "2027-01-05", new Map([["cozy", 0]]))).toBe(0); // family
  });

  it("is nothing when no free room has a price", () => {
    expect(cheapestNightPrice([], "2027-01-05")).toBeNull();
    expect(cheapestNightPrice([room("x", 0)], "2027-01-05")).toBeNull();
  });

  // Beside each room in the room picker (host, 2026-12-31).
  it("prices each room on its own in the room picker, by the same rule", () => {
    expect(roomNightPrice(rooms[0], "2027-01-05")).toBe(100); // King, a Tuesday
    expect(roomNightPrice(rooms[0], "2027-01-09")).toBe(90); // King, a Saturday
    expect(roomNightPrice(rooms[0], "2027-01-05", new Map([["king", 65]]), 5)).toBe(60);
    expect(roomNightPrice(room("x", 0), "2027-01-05")).toBeNull();
  });
});

// The calendar once said "$55" on a night the deals strip sold Cozy at "$45"
// (host, 2026-12-31: "It is inconsistent"). The calendar reads the same set
// prices the strip does, and says when the price is a deal so it can be red
// ("If it is a deal, please show it as red color in the calendar cell").
describe("the price under a night, with prices the host set", () => {
  const room = (id: string, price: number, peakPrice: number | null = null) =>
    ({ id, name: id, price, peakPrice, roomCode: id, active: true }) as roomType;
  const cozy = room("cozy", 55);
  const king = room("king", 68);
  const sat = "2027-01-09";

  it("shows the strip's $45 deal on Cozy's night, and calls it a deal", () => {
    const set = new Map([["cozy|" + sat, 45]]);
    expect(cheapestNightQuote([cozy], sat, undefined, undefined, set)).toEqual({ price: 45, deal: true });
    expect(cheapestNightPrice([king, cozy], sat, undefined, undefined, set)).toBe(45);
    expect(roomNightQuote(cozy, sat, undefined, undefined, set)).toEqual({ price: 45, deal: true });
  });

  it("shows a higher set price as the night's price, not as a deal", () => {
    const set = new Map([["cozy|" + sat, 80]]);
    expect(roomNightQuote(cozy, sat, undefined, undefined, set)).toEqual({ price: 80, deal: false });
    // King is cheaper now, and is no deal.
    expect(cheapestNightQuote([king, cozy], sat, undefined, undefined, set)).toEqual({ price: 68, deal: false });
  });

  it("is no deal with nothing set", () => {
    expect(cheapestNightQuote([king, cozy], sat)).toEqual({ price: 55, deal: false });
  });

  it("does not raise a guest's own rate, and lowers it with a lower set price", () => {
    expect(roomNightPrice(cozy, sat, new Map([["cozy", 50]]), undefined, new Map([["cozy|" + sat, 80]]))).toBe(50);
    expect(roomNightQuote(cozy, sat, new Map([["cozy", 50]]), undefined, new Map([["cozy|" + sat, 40]]))).toEqual({ price: 40, deal: true });
  });

  it("calls a tie a deal when either room at that price is one", () => {
    const set = new Map([["king|" + sat, 55]]);
    expect(cheapestNightQuote([cozy, king], sat, undefined, undefined, set)).toEqual({ price: 55, deal: true });
  });
});
