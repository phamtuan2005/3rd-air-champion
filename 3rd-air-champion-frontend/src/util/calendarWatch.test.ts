import { describe, expect, it, vi } from "vitest";
import { calendarWatch } from "./calendarWatch";

const setUp = () => {
  let stamp = "10-1";
  const readStamp = vi.fn(async () => stamp);
  const readDays = vi.fn(async () => {});
  return { check: calendarWatch(readStamp, readDays), readStamp, readDays, change: (s: string) => { stamp = s; } };
};

describe("calendarWatch", () => {
  it("does not read the calendar again when nothing changed", async () => {
    const w = setUp();
    await w.check();
    await w.check();
    expect(w.readDays).not.toHaveBeenCalled();
  });

  // Kunal, 2026-12-25.
  it("reads it once when a stay went in while TiMag was open behind the lock screen", async () => {
    const w = setUp();
    await w.check();
    w.change("11-2");
    await w.check();
    await w.check();
    expect(w.readDays).toHaveBeenCalledTimes(1);
  });

  it("tries again when the phone had no signal", async () => {
    const w = setUp();
    await w.check();
    w.change("11-2");
    w.readStamp.mockRejectedValueOnce(new Error("offline"));
    await w.check();
    expect(w.readDays).not.toHaveBeenCalled();
    w.readDays.mockRejectedValueOnce(new Error("offline"));
    await w.check();
    await w.check();
    await w.check();
    expect(w.readDays).toHaveBeenCalledTimes(2);
  });

  it("asks one thing at a time", async () => {
    const w = setUp();
    await Promise.all([w.check(), w.check()]);
    expect(w.readStamp).toHaveBeenCalledTimes(1);
  });
});
