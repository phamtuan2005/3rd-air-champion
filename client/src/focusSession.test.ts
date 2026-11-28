import { describe, expect, it } from "vitest";
import { endSession, focusClock, hasWork, leavesPage, readDraft, readSession, timeIsUp, type FocusSession } from "./focusSession";

const exam: FocusSession = { kind: "exam", path: "/physics/abc/exam", startedAt: 0, endsAt: 90 * 60_000, leaves: 0 };
const focus: FocusSession = { kind: "focus", path: "/maths/practice", startedAt: 0, endsAt: null, leaves: 2 };

describe("focus and exam mode", () => {
  it("picks a saved session back up after a reload, so reloading is not a way out", () => {
    expect(readSession(JSON.stringify(exam))).toEqual(exam);
    expect(readSession(JSON.stringify(focus))).toEqual(focus);
  });

  it("ignores anything it did not write, rather than locking the student onto a page", () => {
    expect(readSession(null)).toBeNull();
    expect(readSession("not json")).toBeNull();
    expect(readSession(JSON.stringify({ ...exam, kind: "holiday" }))).toBeNull();
    expect(readSession(JSON.stringify({ ...exam, path: "https://elsewhere.example/" }))).toBeNull();
    // An exam with no clock would never end on its own.
    expect(readSession(JSON.stringify({ ...exam, endsAt: null }))).toBeNull();
    expect(readSession(JSON.stringify({ ...focus, leaves: -3 }))?.leaves).toBe(0);
  });

  it("counts an exam down and focus mode up", () => {
    expect(focusClock(exam, 0)).toBe("1:30:00");
    expect(focusClock(exam, 89 * 60_000 + 55_000)).toBe("0:05");
    expect(focusClock(exam, 100 * 60_000)).toBe("0:00");
    expect(focusClock(focus, 4 * 60_000 + 5_000)).toBe("4:05");
  });

  it("ends an exam when its time is up, and says how long it really ran", () => {
    expect(timeIsUp(exam, 90 * 60_000 - 1)).toBe(false);
    expect(timeIsUp(exam, 90 * 60_000)).toBe(true);
    expect(timeIsUp(focus, 10 ** 12)).toBe(false);
    // Reopened long after the exam ended: it ran 90 minutes, not however long the tab sat there.
    expect(endSession(exam, 300 * 60_000)).toEqual({ kind: "exam", minutes: 90, leaves: 0, timeUp: true });
    expect(endSession({ ...exam, leaves: 1 }, 20 * 60_000)).toEqual({ kind: "exam", minutes: 20, leaves: 1, timeUp: false });
    expect(endSession(focus, 10_000).minutes).toBe(1);
  });

  it("lets links on the same page work and stops every other one", () => {
    const origin = "http://localhost:5173/maths/practice";
    expect(leavesPage("#question-3", focus, origin)).toBe(false);
    expect(leavesPage("/maths/practice#algebra-2", focus, origin)).toBe(false);
    expect(leavesPage("/maths/formulas", focus, origin)).toBe(true);
    expect(leavesPage("/", focus, origin)).toBe(true);
    expect(leavesPage("https://en.wikipedia.org/wiki/Calculus", focus, origin)).toBe(true);
  });
});

describe("a focus session's attempt", () => {
  const draft = { materialId: "m1", fresh: true, annotations: [{ id: "a" }], editedText: null };

  it("comes back after a reload, but only for the document it was written on", () => {
    expect(readDraft(JSON.stringify(draft), "m1")).toEqual(draft);
    expect(readDraft(JSON.stringify(draft), "m2")).toBeNull();
    expect(readDraft("{broken", "m1")).toBeNull();
    expect(readDraft(JSON.stringify({ materialId: "m1", annotations: "nope" }), "m1")).toBeNull();
    expect(readDraft(JSON.stringify({ materialId: "m1", annotations: [] }), "m1")).toEqual({ materialId: "m1", fresh: false, annotations: [], editedText: null });
  });

  it("only counts as work when something was written or edited", () => {
    expect(hasWork({ annotations: [], editedText: null })).toBe(false);
    expect(hasWork({ annotations: [{}], editedText: null })).toBe(true);
    expect(hasWork({ annotations: [], editedText: "" })).toBe(true);
  });
});
