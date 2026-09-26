import type { BoardNode, DiagramBoard } from "@tilearn/shared";
import { describe, expect, it } from "vitest";
import {
  addPoint,
  childPosition,
  clampZoom,
  edgeOfBox,
  fitView,
  scrollAfterZoom,
  siblingPosition,
  stepZoom,
  touchesStroke,
  withEdge,
  withoutNode,
} from "./geometry";

const node = (id: string, x: number, y: number): BoardNode => ({ id, x, y, text: id, colour: "ink", shape: "rounded" });

function mindmap(nodes: BoardNode[], edges: [string, string][]): DiagramBoard {
  return { id: "b", kind: "mindmap", title: "", nodes, edges: edges.map(([from, to], i) => ({ id: `e${i}`, from, to, label: "" })) };
}

describe("drawing", () => {
  it("skips points too close to matter, so a slow pen does not save thousands", () => {
    let points: number[] = [];
    points = addPoint(points, 0.1, 0.1);
    points = addPoint(points, 0.1001, 0.1);
    points = addPoint(points, 0.2, 0.1);
    expect(points).toEqual([0.1, 0.1, 0.2, 0.1]);
  });

  it("erases a stroke touched anywhere along it, not just at its points", () => {
    const stroke = { points: [0, 0, 1, 0], width: 0.01 };
    expect(touchesStroke(stroke, 0.5, 0.01, 0.01)).toBe(true);
    expect(touchesStroke(stroke, 0.5, 0.1, 0.01)).toBe(false);
    expect(touchesStroke({ points: [0.5, 0.5], width: 0.01 }, 0.505, 0.5, 0.01)).toBe(true);
  });
});

describe("zoom", () => {
  it("steps through round numbers and stops at the ends", () => {
    expect(stepZoom(1, 1)).toBe(1.1);
    expect(stepZoom(1.13, -1)).toBe(1.1);
    expect(stepZoom(5, 1)).toBe(5);
    expect(stepZoom(0.25, -1)).toBe(0.25);
    expect(clampZoom(12)).toBe(5);
  });

  it("keeps the point under the cursor in place", () => {
    // 100 px scrolled, cursor 50 px in: the student is looking at 150 px of
    // content, which is 300 px at double zoom, so the scroll becomes 250.
    expect(scrollAfterZoom(100, 50, 1, 2)).toBe(250);
    expect(scrollAfterZoom(0, 50, 1, 0.5)).toBe(0);
  });
});

describe("mind maps", () => {
  it("grows the centre's children to the right, stacked rather than on top of each other", () => {
    const board = mindmap([node("root", 0, 0), node("a", 230, 0)], [["root", "a"]]);
    expect(childPosition(board, "root")).toEqual({ x: 230, y: 64 });
  });

  it("keeps a branch on the left growing left", () => {
    const board = mindmap([node("root", 0, 0), node("left", -230, 0)], [["root", "left"]]);
    expect(childPosition(board, "left").x).toBe(-460);
  });

  it("puts a sibling under its parent's other children", () => {
    const board = mindmap([node("root", 0, 0), node("a", 230, 0), node("b", 230, 64)], [["root", "a"], ["root", "b"]]);
    expect(siblingPosition(board, "a")).toEqual({ parentId: "root", x: 230, y: 128 });
  });

  it("takes a node's arrows with it, so none point at nothing", () => {
    const board = mindmap([node("root", 0, 0), node("a", 230, 0), node("b", 460, 0)], [["root", "a"], ["a", "b"]]);
    expect(withoutNode(board, "a").edges).toEqual([]);
  });

  it("does not draw the same branch twice, either way round", () => {
    const board = mindmap([node("root", 0, 0), node("a", 230, 0)], [["root", "a"]]);
    expect(withEdge(board, { id: "x", from: "a", to: "root", label: "" }).edges).toHaveLength(1);
    expect(withEdge(board, { id: "x", from: "a", to: "a", label: "" }).edges).toHaveLength(1);
  });
});

describe("flow diagrams", () => {
  it("puts the next step underneath, and a second branch beside the first", () => {
    const board: DiagramBoard = { ...mindmap([node("start", 0, 0)], []), kind: "flow" };
    expect(childPosition(board, "start")).toEqual({ x: 0, y: 110 });
    const branched: DiagramBoard = { ...mindmap([node("start", 0, 0), node("yes", 0, 110)], [["start", "yes"]]), kind: "flow" };
    expect(childPosition(branched, "start")).toEqual({ x: 200, y: 110 });
  });

  it("stops an arrow at the edge of the box, not in its middle", () => {
    expect(edgeOfBox({ x: 0, y: 0 }, { width: 100, height: 40 }, 0, 200, 0)).toEqual({ x: 0, y: 20 });
    expect(edgeOfBox({ x: 0, y: 0 }, { width: 100, height: 40 }, 300, 0, 0)).toEqual({ x: 50, y: 0 });
  });

  it("leaves a decision from the diamond, not from the corner of the box around it", () => {
    // Heading diagonally, a box's corner is at (50, 20); the diamond's edge is
    // halfway there.
    const out = edgeOfBox({ x: 0, y: 0 }, { width: 100, height: 40 }, 100, 40, 0, "decision");
    expect(out.x).toBeCloseTo(25);
    expect(out.y).toBeCloseTo(10);
  });
});

describe("fitting a board on screen", () => {
  it("centres the nodes and never blows a single one up past 125%", () => {
    const view = fitView([node("a", 0, 0)], { a: { width: 100, height: 40 } }, { width: 800, height: 600 });
    expect(view).toEqual({ x: 400, y: 300, scale: 1.25 });
  });
});
