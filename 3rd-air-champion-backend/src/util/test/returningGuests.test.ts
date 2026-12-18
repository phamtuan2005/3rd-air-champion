import { GuestIdentity, StayStart, isReturningStay } from "../returningGuests";

const AIRBNB = "guest-airbnb-placeholder";
const IRINA = "guest-irina";
const DAVID = "guest-david";

const guests = new Map<string, GuestIdentity>([
  [IRINA, { name: "Irina Vaysertreyger", phone: "+1 (408) 555-0142" }],
  [DAVID, { name: "David Tran", phone: "408-555-0199" }],
]);

const stay = (s: Partial<StayStart> & { guestId: string; start: string }): StayStart => ({
  alias: "",
  description: "",
  lastNight: s.start,
  ...s,
});

const returning = (arriving: StayStart, past: StayStart[]) => isReturningStay(arriving, past, AIRBNB, guests);

describe("isReturningStay — house guests", () => {
  const arriving = stay({ guestId: IRINA, start: "2026-12-20", lastNight: "2026-12-22" });

  it("is a return when the same guest has an earlier stay", () => {
    expect(returning(arriving, [stay({ guestId: IRINA, start: "2026-11-02", lastNight: "2026-11-04" })])).toBe(true);
  });

  it("is a first stay when the guest has none before", () => {
    expect(returning(arriving, [])).toBe(false);
  });

  it("does not count the arriving stay itself, or a later one", () => {
    // A guest who booked two stays ahead is not returning on the first of them.
    expect(
      returning(arriving, [
        stay({ guestId: IRINA, start: "2026-12-20", lastNight: "2026-12-22" }),
        stay({ guestId: IRINA, start: "2027-01-10" }),
      ]),
    ).toBe(false);
  });

  it("does not count somebody else's stays", () => {
    expect(returning(arriving, [stay({ guestId: DAVID, start: "2026-10-01" })])).toBe(false);
  });

  it("is not a return when it carries straight on from a stay — an extension or a room move", () => {
    // Out of Cozy on the 20th, into Queen the same day: one visit, and the
    // treat was already in the first room.
    const move = [stay({ guestId: IRINA, start: "2026-12-15", lastNight: "2026-12-19" })];
    expect(returning(arriving, move)).toBe(false);
  });

  it("stays a return when the guest leaves and comes back a day later", () => {
    const gap = [stay({ guestId: IRINA, start: "2026-12-15", lastNight: "2026-12-18" })];
    expect(returning(arriving, gap)).toBe(true);
  });

  it("is not a return on the move even with an older visit behind it", () => {
    // Welcomed back on the 15th already; the second room of the same visit
    // does not get a second bag.
    expect(
      returning(arriving, [
        stay({ guestId: IRINA, start: "2026-09-01", lastNight: "2026-09-03" }),
        stay({ guestId: IRINA, start: "2026-12-15", lastNight: "2026-12-19" }),
      ]),
    ).toBe(false);
  });

  it("counts an AirBnB stay from before they booked direct, when name and phone agree", () => {
    const past = [
      stay({
        guestId: AIRBNB,
        alias: "Irina V",
        description: "Phone Number (Last 4 Digits): 0142",
        start: "2026-08-10",
        lastNight: "2026-08-12",
      }),
    ];
    expect(returning(arriving, past)).toBe(true);
  });

  it("does not count an AirBnB Irina with another phone, or with no phone on record", () => {
    const otherPhone = stay({
      guestId: AIRBNB,
      alias: "Irina",
      description: "Phone Number (Last 4 Digits): 7777",
      start: "2026-08-10",
    });
    // A name-only match is a maybe for the host; TiMag never counts it.
    const noPhone = stay({ guestId: AIRBNB, alias: "Irina", start: "2026-08-10" });
    expect(returning(arriving, [otherPhone, noPhone])).toBe(false);
  });

  it("is never a return for a stay with no guest on it", () => {
    expect(returning(stay({ guestId: "", start: "2026-12-20" }), [stay({ guestId: "", start: "2026-11-01" })])).toBe(
      false,
    );
  });
});

describe("isReturningStay — AirBnB stays", () => {
  const arriving = stay({
    guestId: AIRBNB,
    alias: "Marco",
    description: "Phone Number (Last 4 Digits): 1234",
    start: "2026-12-20",
  });

  it("is a return when the same alias stayed before (TiMag's RebookCount)", () => {
    expect(returning(arriving, [stay({ guestId: AIRBNB, alias: "marco ", start: "2026-06-01" })])).toBe(true);
  });

  it("is not a return for another alias", () => {
    expect(returning(arriving, [stay({ guestId: AIRBNB, alias: "Maria", start: "2026-06-01" })])).toBe(false);
  });

  it("is a different Marco when both stays carry the phone's last four and they differ", () => {
    const past = [
      stay({ guestId: AIRBNB, alias: "Marco", description: "Phone Number (Last 4 Digits): 9999", start: "2026-06-01" }),
    ];
    expect(returning(arriving, past)).toBe(false);
  });

  it("cannot tell anyone apart without an alias", () => {
    const blank = stay({ guestId: AIRBNB, alias: "", start: "2026-12-20" });
    expect(returning(blank, [stay({ guestId: AIRBNB, alias: "", start: "2026-06-01" })])).toBe(false);
  });
});
