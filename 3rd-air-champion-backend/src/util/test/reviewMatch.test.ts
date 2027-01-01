import { LONG_WORDS, onFileFromPage, ReviewIdentity, sameReview } from "../reviewMatch";

// Hakim's "Great" on Cozy was refused because an earlier guest had written
// "Great" too (host, 2027-01-01). Each case here is the same words in the same
// room; what differs is who, which stay, and how much of that is on record.
const review = (o: Partial<ReviewIdentity> = {}): ReviewIdentity => ({ guestName: "", stayDate: "", reviewMonth: "", ...o });
const hakim = review({ guestName: "Hakim", stayDate: "2026-12-31", reviewMonth: "2027-01" });
const long = "x".repeat(LONG_WORDS);

describe("a review added in the form, against one on file in the same words", () => {
  const same = (kept: Partial<ReviewIdentity>, added = hakim, words = "Great") => sameReview(review(kept), added, words);

  it("is new when another guest wrote the one on file", () => {
    expect(same({ guestName: "Ana", stayDate: "2026-11-02" })).toBe(false);
    // Off a pasted page: a month, no night. Even the same month.
    expect(same({ guestName: "Ana", reviewMonth: "2027-01" })).toBe(false);
    expect(same({ guestName: "Ana" })).toBe(false);
  });

  it("is new when the same guest came back and said it again", () => {
    expect(same({ guestName: "Hakim", stayDate: "2026-06-10" })).toBe(false);
    expect(same({ guestName: "Hakim", reviewMonth: "2026-06" })).toBe(false);
  });

  it("is the one on file for the same guest and stay, however much of that is on record", () => {
    expect(same({ guestName: "Hakim", stayDate: "2026-12-31" })).toBe(true);
    expect(same({ guestName: "hakim Ali", reviewMonth: "2027-01" })).toBe(true);
    // The month can be off by one: "2 weeks ago", read on another day.
    expect(same({ guestName: "Hakim", reviewMonth: "2026-12" })).toBe(true);
    expect(same({ guestName: "Hakim" })).toBe(true);
    // No name, or one since corrected.
    expect(same({ reviewMonth: "2027-01" })).toBe(true);
    expect(same({})).toBe(true);
    expect(same({ guestName: "Hakeem", postedName: "Hakim" })).toBe(true);
    // One room, one night: one stay, whoever it is filed under.
    expect(same({ guestName: "H.", stayDate: "2026-12-31" })).toBe(true);
  });

  it("is new when the one on file was there before the stay, even with no name or date on it", () => {
    expect(same({ createdAt: "2026-10-07T18:00:00.000Z" })).toBe(false);
    expect(same({ createdAt: "2026-12-31T18:00:00.000Z" })).toBe(false);
    expect(same({ createdAt: "2027-01-01T18:00:00.000Z" })).toBe(true);
  });

  it("takes long words for one review whose name was read wrong", () => {
    expect(same({ guestName: "Sacramento, California", reviewMonth: "2027-01" }, hakim, long)).toBe(true);
  });
});

describe("the reviews of a pasted page, against those on file", () => {
  const onFile = (page: Partial<ReviewIdentity>[], kept: Partial<ReviewIdentity>[], words = "Great") =>
    onFileFromPage(page.map(review), kept.map(review), words);

  it("finds the new guest's among the same words already on file", () => {
    const page = [
      { guestName: "Hakim", reviewMonth: "2027-01" },
      { guestName: "Ana", reviewMonth: "2026-11" },
    ];
    // By number alone the first "Great" counted as on file and Ana's second
    // one was the one added.
    expect(onFile(page, [{ guestName: "Ana", reviewMonth: "2026-11" }])).toEqual([false, true]);
    // Only the top of the page pasted.
    expect(onFile([page[0]], [{ guestName: "Ana", reviewMonth: "2026-11" }])).toEqual([false]);
    // And pasted again: nothing new, in any order.
    expect(onFile(page, [...page].reverse())).toEqual([true, true]);
  });

  it("never adds a second copy of a review on file with no name, no date, or a month that moved", () => {
    expect(onFile([{ guestName: "Ana", reviewMonth: "2026-11" }], [{}])).toEqual([true]);
    expect(onFile([{ guestName: "Ana", reviewMonth: "2026-11" }], [{ guestName: "Ana" }])).toEqual([true]);
    expect(onFile([{ guestName: "Ana", reviewMonth: "2026-01" }], [{ guestName: "Ana", reviewMonth: "2025-02" }])).toEqual([true]);
    expect(onFile([{ guestName: "", reviewMonth: "" }], [{ guestName: "Ana", stayDate: "2026-11-02" }])).toEqual([true]);
    expect(onFile([{ guestName: "Maria" }], [{ guestName: "Sacramento, California" }], long)).toEqual([true]);
  });

  it("gives the record with no name to the guest no other record is for", () => {
    const kept = [{}, { guestName: "Hakim" }];
    expect(onFile([{ guestName: "Hakim" }, { guestName: "Ana" }], kept)).toEqual([true, true]);
  });

  it("keeps a guest's second copy as a second review, once (Wan-Lin on King)", () => {
    const w = { guestName: "Wan-Lin (Christine) Chen", reviewMonth: "2026-09" };
    expect(onFile([w, w], [w])).toEqual([true, false]);
    expect(onFile([w, w], [w, w])).toEqual([true, true]);
  });
});
