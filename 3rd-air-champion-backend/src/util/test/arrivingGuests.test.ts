import { arrivingGuestCounts, arrivingNeeds, dayKey, shiftKey } from "../arrivingGuests";

const R1 = "room-cozy";
const R2 = "room-queen";

describe("arrivingGuestCounts", () => {
  it("uses a same-day check-in — the morning cleaned for someone arriving that afternoon", () => {
    const counts = arrivingGuestCounts(
      [{ date: "2026-08-20", roomId: R1, guests: 3 }],
      [{ date: "2026-08-20", roomId: R1 }],
    );
    expect(counts.get(`2026-08-20|${R1}`)).toBe(3);
  });

  it("looks forward to the next stay when nobody arrives that day", () => {
    const counts = arrivingGuestCounts(
      [{ date: "2026-08-25", roomId: R1, guests: 2 }],
      [{ date: "2026-08-20", roomId: R1 }],
    );
    expect(counts.get(`2026-08-20|${R1}`)).toBe(2);
  });

  it("takes the FIRST arrival, not the largest or the last", () => {
    const counts = arrivingGuestCounts(
      [
        { date: "2026-08-28", roomId: R1, guests: 4 },
        { date: "2026-08-22", roomId: R1, guests: 1 },
      ],
      [{ date: "2026-08-20", roomId: R1 }],
    );
    expect(counts.get(`2026-08-20|${R1}`)).toBe(1);
  });

  it("never reads a stay that already began — only ones that start", () => {
    // The booking runs 18th–24th. It is not an arrival for the 20th, and the
    // room has nothing else booked, so there is no count to give.
    const counts = arrivingGuestCounts(
      [{ date: "2026-08-18", roomId: R1, guests: 5 }],
      [{ date: "2026-08-20", roomId: R1 }],
    );
    expect(counts.has(`2026-08-20|${R1}`)).toBe(false);
  });

  it("keeps rooms apart — another room's guests are not this room's", () => {
    const counts = arrivingGuestCounts(
      [{ date: "2026-08-21", roomId: R2, guests: 6 }],
      [{ date: "2026-08-20", roomId: R1 }],
    );
    expect(counts.has(`2026-08-20|${R1}`)).toBe(false);
  });

  it("gives nothing when the next arrival is beyond the lookahead", () => {
    const counts = arrivingGuestCounts(
      [{ date: "2026-10-01", roomId: R1, guests: 2 }],
      [{ date: "2026-08-20", roomId: R1 }],
    );
    expect(counts.has(`2026-08-20|${R1}`)).toBe(false);
  });

  it("includes the last day of the lookahead and excludes the one after", () => {
    const cleanings = [{ date: "2026-08-20", roomId: R1 }];
    expect(
      arrivingGuestCounts([{ date: "2026-09-19", roomId: R1, guests: 2 }], cleanings).get(
        `2026-08-20|${R1}`,
      ),
    ).toBe(2);
    expect(
      arrivingGuestCounts([{ date: "2026-09-20", roomId: R1, guests: 2 }], cleanings).has(
        `2026-08-20|${R1}`,
      ),
    ).toBe(false);
  });

  it("counts a booking with no headcount recorded as one person, not zero", () => {
    const counts = arrivingGuestCounts(
      [{ date: "2026-08-20", roomId: R1, guests: 0 }],
      [{ date: "2026-08-20", roomId: R1 }],
    );
    expect(counts.get(`2026-08-20|${R1}`)).toBe(1);
  });

  it("answers each cleaning in a multi-room day separately", () => {
    const counts = arrivingGuestCounts(
      [
        { date: "2026-08-20", roomId: R1, guests: 2 },
        { date: "2026-08-23", roomId: R2, guests: 4 },
      ],
      [
        { date: "2026-08-20", roomId: R1 },
        { date: "2026-08-20", roomId: R2 },
      ],
    );
    expect(counts.get(`2026-08-20|${R1}`)).toBe(2);
    expect(counts.get(`2026-08-20|${R2}`)).toBe(4);
  });
});

describe("arrivingNeeds — early check-in", () => {
  // TiWork turns this into "clean this room first". It is only true of the
  // morning the early guest actually arrives; any other day the room is ready
  // in time anyway, and a tag that is usually wrong teaches cleaners to skip it.
  it("flags a same-day early arrival", () => {
    const needs = arrivingNeeds(
      [{ date: "2026-08-20", roomId: R1, guests: 2, earlyCheckin: true }],
      [{ date: "2026-08-20", roomId: R1 }],
    );
    expect(needs.get(`2026-08-20|${R1}`)?.earlyCheckin).toBe(true);
  });

  // The hour is the cleaner's deadline (host, 2026-12-19), so it travels with
  // the flag, and only on the morning the flag holds.
  it("carries the early guest's hour to that morning's clean only", () => {
    const arrivals = [{ date: "2026-08-20", roomId: R1, guests: 2, earlyCheckin: true, earlyCheckinAt: "13:30" }];
    const same = arrivingNeeds(arrivals, [{ date: "2026-08-20", roomId: R1 }]);
    expect(same.get(`2026-08-20|${R1}`)?.earlyCheckinAt).toBe("13:30");
    const before = arrivingNeeds(arrivals, [{ date: "2026-08-18", roomId: R1 }]);
    expect(before.get(`2026-08-18|${R1}`)?.earlyCheckinAt).toBe("");
  });

  it("does not flag a clean days before the early guest arrives", () => {
    const needs = arrivingNeeds(
      [{ date: "2026-08-23", roomId: R1, guests: 2, earlyCheckin: true }],
      [
        { date: "2026-08-20", roomId: R1 },
        { date: "2026-08-23", roomId: R1 },
      ],
    );
    expect(needs.get(`2026-08-20|${R1}`)?.earlyCheckin).toBe(false);
    // ...and reading the earlier clean must not wipe the flag off the arrival
    // day's own clean.
    expect(needs.get(`2026-08-23|${R1}`)?.earlyCheckin).toBe(true);
  });
});

describe("arrivingNeeds — special request", () => {
  // The host's own words for the arriving stay ("comforter cover free of
  // detergent odor", 2026-11-24). Like the sofa bed, it travels to the clean
  // that prepares the room for that stay, even days before, because the
  // bedding is made up then.
  it("carries the arriving stay's request to the clean that prepares the room", () => {
    const needs = arrivingNeeds(
      [{ date: "2026-08-23", roomId: R1, guests: 2, specialRequest: "Comforter cover free of detergent odor" }],
      [
        { date: "2026-08-20", roomId: R1 },
        { date: "2026-08-20", roomId: R2 },
      ],
    );
    expect(needs.get(`2026-08-20|${R1}`)?.specialRequest).toBe("Comforter cover free of detergent odor");
    // Another room's clean is not told about it.
    expect(needs.get(`2026-08-20|${R2}`)).toBeUndefined();
  });

  it("is empty, not undefined, when the stay asked for nothing", () => {
    const needs = arrivingNeeds(
      [{ date: "2026-08-20", roomId: R1, guests: 2 }],
      [{ date: "2026-08-20", roomId: R1 }],
    );
    expect(needs.get(`2026-08-20|${R1}`)?.specialRequest).toBe("");
  });
});

describe("arrivingNeeds — returning guest", () => {
  it("asks for snacks only when the returning guest arrives that day", () => {
    // It used to carry the next stay's mark from a day or two ahead, and
    // TiWork asked for snacks in a room not booked that day (host, 2026-12-20).
    const needs = arrivingNeeds(
      [
        { date: "2026-08-20", roomId: R1, guests: 1, returning: true },
        { date: "2026-08-21", roomId: R2, guests: 1, returning: true },
      ],
      [
        { date: "2026-08-20", roomId: R1 },
        { date: "2026-08-20", roomId: R2 },
      ],
    );
    expect(needs.get(`2026-08-20|${R1}`)?.returning).toBe(true);
    expect(needs.get(`2026-08-20|${R2}`)?.returning).toBe(false);
  });

  it("is false for a first stay, and when the caller never asked", () => {
    const needs = arrivingNeeds(
      [
        { date: "2026-08-20", roomId: R1, guests: 2, returning: false },
        { date: "2026-08-20", roomId: R2, guests: 2 },
      ],
      [
        { date: "2026-08-20", roomId: R1 },
        { date: "2026-08-20", roomId: R2 },
      ],
    );
    expect(needs.get(`2026-08-20|${R1}`)?.returning).toBe(false);
    expect(needs.get(`2026-08-20|${R2}`)?.returning).toBe(false);
  });
});

describe("date keys", () => {
  it("crosses a month end without slipping a day", () => {
    expect(shiftKey("2026-08-31", 1)).toBe("2026-09-01");
    expect(shiftKey("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("reads a stored date as its UTC day, the way every screen keys it", () => {
    expect(dayKey(new Date("2026-08-20T00:00:00.000Z"))).toBe("2026-08-20");
    expect(dayKey("2026-08-20T07:00:00.000Z")).toBe("2026-08-20");
  });
});
