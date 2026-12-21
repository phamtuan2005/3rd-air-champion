import { samePhone, stayShows } from "../stayCodeRules";
import { isFullPhone } from "../usPhone";

// 2026-12-20: the door code, the room codes and the address went to every
// TiBook visitor with the house. They now come only with a guest's own stay,
// on the terms TiBook already showed them by.

describe("when a stay brings its codes", () => {
  // Dec 24, two nights: checks out Dec 26.
  const shows = (today: string) => stayShows("2026-12-24", 2, today);

  it("keeps them back more than three days out, but gives the address", () => {
    expect(shows("2026-12-20")).toEqual({ address: true, codes: false });
  });

  it("gives them from three days before check-in", () => {
    expect(shows("2026-12-21").codes).toBe(true);
  });

  it("still gives them on the checkout morning", () => {
    expect(shows("2026-12-26")).toEqual({ address: true, codes: true });
  });

  it("gives nothing once the stay is over", () => {
    expect(shows("2026-12-27")).toEqual({ address: false, codes: false });
  });

  it("counts a stay with no nights on record as one night", () => {
    expect(stayShows("2026-12-24", 0, "2026-12-25").codes).toBe(true);
    expect(stayShows("2026-12-24", 0, "2026-12-26").codes).toBe(false);
  });
});

describe("whose codes they are", () => {
  it("matches the same number however it was typed", () => {
    expect(samePhone("+1 (408) 306-2219", "408-306-2219")).toBe(true);
    expect(samePhone("14083062219", "4083062219")).toBe(true);
  });

  // The unanchored lookup finds a guest by part of their number; the codes go
  // only when the number is theirs, digit for digit.
  it("refuses a number the guest's only contains", () => {
    expect(samePhone("4083062219", "083062219")).toBe(false);
    expect(samePhone("4083062219", "4083062218")).toBe(false);
  });

  it("refuses a short number even when it is equal", () => {
    expect(samePhone("306221", "306221")).toBe(false);
  });
});

describe("a whole phone number", () => {
  // "408" used to find the first guest whose number held 408.
  it("is ten digits or more", () => {
    expect(isFullPhone("408")).toBe(false);
    expect(isFullPhone("306-2219")).toBe(false);
    expect(isFullPhone("(408) 306-2219")).toBe(true);
    expect(isFullPhone("+84 912 345 678")).toBe(true);
    expect(isFullPhone("138 1234 5678")).toBe(true);
    expect(isFullPhone("14083062219")).toBe(true);
  });

  it("does not count a +1 as a digit of the number", () => {
    expect(isFullPhone("+1 408 306 221")).toBe(false);
  });

  it("is never anything that is not a number", () => {
    expect(isFullPhone(undefined)).toBe(false);
    expect(isFullPhone({})).toBe(false);
  });
});
