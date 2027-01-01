import { describe, expect, it } from "vitest";
import { alreadyOnFile, loggedQuestion } from "./ttQuestionLog";

// The question a guest typed leaves the phone for the host's log. Their own
// number and email must not go with it; the question itself must.
describe("loggedQuestion", () => {
  it("takes out a phone number and an email, and keeps what was asked", () => {
    const q = loggedQuestion("Is King free Oct 10? Text me on 415-555-0100 or jo@mail.com");
    expect(q).not.toMatch(/555|jo@mail\.com/);
    expect(q).toContain("Is King free Oct 10?");
  });

  it("caps a very long question", () => {
    expect(loggedQuestion("a ".repeat(500)).length).toBeLessThanOrEqual(300);
  });
});

describe("loggedQuestion and door codes", () => {
  it("takes out a door code typed without its #, and keeps a year", () => {
    expect(loggedQuestion("my code 4821 doesn't work")).toBe("my code (hidden) doesn't work");
    expect(loggedQuestion("Is King free Oct 10 2026?")).toBe("Is King free Oct 10 2026?");
  });
});

describe("alreadyOnFile", () => {
  it("names whose review is there, so the host can see it is not another guest's", () => {
    expect(alreadyOnFile("Cozy", { guestName: "Hakim Ali", stayDate: "2026-12-31", reviewMonth: "2027-01" })).toBe(
      "Hakim's review in these words is already on file for Cozy (stay from Dec 31, 2026) — not added again.",
    );
    expect(alreadyOnFile("Cozy", { guestName: "Ana", stayDate: "", reviewMonth: "2026-11" })).toContain("Cozy (November 2026)");
  });

  it("says how to tell two apart when the one on file has no name, and still works with an older server", () => {
    expect(alreadyOnFile("Cozy", { guestName: "", stayDate: "", reviewMonth: "" })).toContain("add their name to it");
    expect(alreadyOnFile("Cozy")).toBe("That review is already on file for Cozy — not added again.");
  });
});
