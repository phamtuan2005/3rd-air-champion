import { describe, expect, it } from "vitest";
import { lateCheckoutTime } from "./lateCheckout";

// The hour a late-checkout guest leaves, read from the host's words. It sets
// when TiWork tells the cleaner to start that room (host, 2026-12-05).
const at = (specialRequest: string, notes = "") => lateCheckoutTime({ specialRequest, notes })?.label ?? null;

describe("reading the late checkout time", () => {
  it("reads the common ways a host writes it", () => {
    expect(at("Late checkout 1pm")).toBe("1pm");
    expect(at("late check-out at 12:30 PM please")).toBe("12:30pm");
    expect(at("checkout at 2")).toBe("2pm");
    expect(at("Leaving around 1:30")).toBe("1:30pm");
    expect(at("late checkout until noon")).toBe("noon");
    expect(at("2pm checkout")).toBe("2pm");
    expect(at("late checkout 14:00")).toBe("2pm");
  });

  it("does not take a time that belongs to an arrival", () => {
    expect(at("Late checkout requested, arriving 1am Tuesday")).toBeNull();
    expect(at("Lands 1am; late checkout 1pm")).toBe("1pm");
  });

  it("does not take a guest count or a room number for a time", () => {
    expect(at("late checkout, 2 guests")).toBeNull();
    expect(at("Room 9 checkout")).toBeNull();
  });

  it("ignores times with no checkout word near them", () => {
    expect(at("Comforter cover free of detergent odor. Arrives 3pm")).toBeNull();
  });

  it("prefers this stay's special request over the guest-wide notes", () => {
    // Notes are copied onto every stay the guest has in the room, so an old
    // visit's "late checkout 3pm" can still be sitting in them.
    expect(at("late checkout 1pm", "late checkout 3pm")).toBe("1pm");
    expect(at("", "late checkout 3pm")).toBe("3pm");
  });

  it("orders by the clock, not by the label", () => {
    const one = lateCheckoutTime({ specialRequest: "checkout 1pm" })!;
    const noon = lateCheckoutTime({ specialRequest: "checkout noon" })!;
    expect(noon.minutes).toBeLessThan(one.minutes);
  });
});
