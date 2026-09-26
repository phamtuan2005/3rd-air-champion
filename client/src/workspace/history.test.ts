import { describe, expect, it } from "vitest";
import { change, redo, startHistory, undo } from "./history";

describe("undo and redo", () => {
  it("steps back and forward", () => {
    let h = startHistory("a");
    h = change(h, "b");
    h = change(h, "c");
    h = undo(h);
    expect(h.present).toBe("b");
    h = redo(h);
    expect(h.present).toBe("c");
  });

  it("makes one drag one undo, however many moves it took", () => {
    let h = startHistory(0);
    for (let x = 1; x <= 50; x++) h = change(h, x, "drag-node-1");
    expect(undo(h).present).toBe(0);
  });

  it("starts a new step when the same box is dragged again after an undo", () => {
    let h = startHistory(0);
    h = change(h, 1, "drag-node-1");
    h = undo(h);
    h = change(h, 2, "drag-node-1");
    expect(h.past).toEqual([0]);
  });

  it("forgets what was undone once something new is done", () => {
    let h = startHistory("a");
    h = change(h, "b");
    h = undo(h);
    h = change(h, "c");
    expect(redo(h).present).toBe("c");
  });
});
