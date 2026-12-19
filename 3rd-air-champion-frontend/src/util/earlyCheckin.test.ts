import { describe, expect, it } from "vitest";
import { EARLY_CHECKIN_TIMES, compareEarlyCheckin, earlyCheckinLabel, earlyCheckinMinutes } from "./earlyCheckin";

// Host, 2026-12-19: an early check-in was only yes/no, so the cleaner knew to
// go first but not by when. The hour is their deadline.
describe("early check-in hour", () => {
  it("offers the half hours the host asked for", () => {
    expect(EARLY_CHECKIN_TIMES).toContain("12:00");
    expect(EARLY_CHECKIN_TIMES).toContain("13:00");
    expect(EARLY_CHECKIN_TIMES).toContain("13:30");
    expect(EARLY_CHECKIN_TIMES[0]).toBe("08:00");
    expect(EARLY_CHECKIN_TIMES[EARLY_CHECKIN_TIMES.length - 1]).toBe("15:30");
  });

  it("says the hour the way the house writes it", () => {
    expect(earlyCheckinLabel("13:30")).toBe("1:30pm");
    expect(earlyCheckinLabel("13:00")).toBe("1pm");
    expect(earlyCheckinLabel("12:00")).toBe("noon");
    expect(earlyCheckinLabel("09:30")).toBe("9:30am");
    expect(earlyCheckinLabel("")).toBe("");
    expect(earlyCheckinLabel("1pm")).toBe("");
  });

  it("puts the earlier arrival first, and an unknown hour after every known one", () => {
    const rooms = ["", "13:30", "12:00", undefined, "13:00"];
    expect([...rooms].sort(compareEarlyCheckin)).toEqual(["12:00", "13:00", "13:30", "", undefined]);
    expect(earlyCheckinMinutes("13:30")).toBe(810);
  });
});
