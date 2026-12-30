import { describe, expect, it } from "vitest";
import { canWishListNight, nightStatus, openNightsIn } from "./nightStatus";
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
