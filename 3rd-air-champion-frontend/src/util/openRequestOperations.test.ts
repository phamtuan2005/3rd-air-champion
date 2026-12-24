import { describe, expect, it } from "vitest";
import { OpenRequest, canBePaid } from "./openRequestOperations";

const request = (over: Partial<OpenRequest>, nights = 1): OpenRequest => ({
  id: "r", waitsFor: "answer", name: "Rostam", hasPhone: true, sentAt: "2026-12-24T19:18:00Z", total: 60,
  stays: [{ id: "", room: "Chill", start: "2027-02-08", nights, guests: 1, owed: 60 }],
  ...over,
});

// The button books and texts in one tap, so it is only there when there is
// something to have been paid for.
describe("when a request offers Payment received", () => {
  it("does for one with money in it, answered or not", () => {
    expect(canBePaid(request({}))).toBe(true);
    expect(canBePaid(request({ waitsFor: "payment" }))).toBe(true);
    // Earlier part payments covered it: still on hold, still to be confirmed.
    expect(canBePaid(request({ waitsFor: "payment", total: 0 }))).toBe(true);
  });
  it("does not for a wish-list request or family's $0 stay", () => {
    expect(canBePaid(request({ total: 0 }, 0))).toBe(false);
    expect(canBePaid(request({ total: 0 }))).toBe(false);
  });
});
