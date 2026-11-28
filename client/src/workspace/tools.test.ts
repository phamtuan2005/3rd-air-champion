import type { Annotation } from "@tilearn/shared";
import { describe, expect, it } from "vitest";
import { GRID_STEP, aligned, boundsOf, edgeNear, formatCm, gapsBetween, insidePolygon, lassoPicks, moved, onGrid, projectOnto, rulerEdges, snapAngle } from "./geometry";

const square = [0, 0, 1, 0, 1, 1, 0, 1];
const stroke = (id: string, points: number[]): Annotation => ({ id, kind: "pen", page: 0, colour: "ink", width: 0.01, points });

describe("the lasso", () => {
  it("knows inside from outside", () => {
    expect(insidePolygon(0.5, 0.5, square)).toBe(true);
    expect(insidePolygon(1.5, 0.5, square)).toBe(false);
  });

  it("takes a stroke that is mostly inside, and leaves one it only clips", () => {
    const mostly = stroke("mostly", [0.2, 0.5, 0.5, 0.5, 0.8, 0.5, 1.2, 0.5]);
    const clipped = stroke("clipped", [0.9, 0.5, 1.5, 0.5, 2, 0.5, 3, 0.5]);
    const note: Annotation = { id: "note", kind: "note", page: 0, colour: "yellow", x: 0.3, y: 0.3, text: "" };
    expect(lassoPicks([mostly, clipped, note], square)).toEqual(["mostly", "note"]);
  });

  it("catches nothing with a loop too short to enclose anything", () => {
    expect(lassoPicks([stroke("a", [0.5, 0.5])], [0, 0, 1, 1])).toEqual([]);
  });

  it("moves strokes and notes together, and measures them including the pen's width", () => {
    const s = stroke("s", [0.1, 0.1, 0.2, 0.3]);
    const b = boundsOf([s])!;
    expect([b.left, b.top, b.right, b.bottom].map((n) => Math.round(n * 1000) / 1000)).toEqual([0.095, 0.095, 0.205, 0.305]);
    const m = moved(s, 0.1, -0.05);
    expect("points" in m && m.points).toEqual([0.2, 0.05, 0.3, 0.25]);
  });
});

describe("the ruler", () => {
  it("has its edges either side of its centre, turned with it", () => {
    const [top, bottom] = rulerEdges(100, 100, 0, 40);
    expect([top.x, top.y, bottom.y]).toEqual([100, 80, 120]);
    const [upright] = rulerEdges(0, 0, 90, 40);
    expect(upright.x).toBeCloseTo(20);
    expect(upright.dy).toBeCloseTo(1);
  });

  it("pulls a pen that starts beside an edge onto it, and leaves one that starts far off", () => {
    const edges = rulerEdges(100, 100, 0, 40);
    expect(edgeNear(150, 75, edges, 24)).toBe(edges[0]);
    expect(edgeNear(150, 124, edges, 24)).toBe(edges[1]);
    expect(edgeNear(150, 20, edges, 24)).toBeNull();
    expect(projectOnto(150, 75, edges[0])).toEqual({ x: 150, y: 80 });
  });

  it("clicks onto flat, upright and diagonal, but not onto angles further off", () => {
    expect(snapAngle(44)).toBe(45);
    expect(snapAngle(-1)).toBe(0);
    expect(snapAngle(361)).toBe(0);
    expect(snapAngle(30)).toBe(30);
  });
});

describe("a table on the page", () => {
  const table: Annotation = { id: "t", kind: "table", page: 0, colour: "ink", x: 0.1, y: 0.2, width: 0.5, size: 0.02, rows: [["a", "b"], ["c", "d"]] };

  it("is caught by the lasso at its corner and measured across its full width", () => {
    expect(lassoPicks([table], square)).toEqual(["t"]);
    const b = boundsOf([table])!;
    expect(b.right).toBeCloseTo(0.6);
    expect(b.bottom).toBeCloseTo(0.2 + 2 * 0.02 * 2.2);
  });

  it("moves as one, cells and all", () => {
    const m = moved(table, 0.1, 0.1);
    expect(m.kind === "table" && [m.x, m.y, m.rows]).toEqual([0.2, 0.3, [["a", "b"], ["c", "d"]]]);
  });
});

describe("auto-align", () => {
  it("puts a corner on the nearest grid line", () => {
    expect(onGrid(GRID_STEP * 3.4)).toBeCloseTo(GRID_STEP * 3);
    expect(onGrid(GRID_STEP * 3.6)).toBeCloseTo(GRID_STEP * 4);
  });

  it("lines up with something already on the page before the grid", () => {
    // Placed by eye before auto-align was on: off the grid.
    const earlier = { x: 0.1234, y: 0.3011 };
    const [x, y] = aligned(0.126, 0.5, [earlier]);
    expect(x).toBe(0.1234);
    expect(y).toBeCloseTo(onGrid(0.5));
  });

  it("leaves something further off to the grid", () => {
    expect(aligned(0.2, 0.2, [{ x: 0.23, y: 0.23 }])).toEqual([onGrid(0.2), onGrid(0.2)]);
  });

  it("lets a nudge of one grid step leave a neighbour's edge rather than snapping back to it", () => {
    const neighbour = { x: 0.1234, y: 0 };
    const [x] = aligned(neighbour.x + GRID_STEP, 0, [neighbour]);
    expect(x).toBeGreaterThan(neighbour.x);
  });
});

describe("measuring between two things", () => {
  const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });

  it("measures edge to edge, whichever is picked first", () => {
    const a = box(0.1, 0.1, 0.3, 0.2);
    const b = box(0.5, 0.4, 0.7, 0.5);
    const gaps = gapsBetween(b, a);
    expect(gaps.across && gaps.across.to - gaps.across.from).toBeCloseTo(0.2);
    expect(gaps.down && gaps.down.to - gaps.down.from).toBeCloseTo(0.2);
  });

  it("has no gap across for two boxes stacked one over the other", () => {
    const gaps = gapsBetween(box(0.1, 0.1, 0.4, 0.2), box(0.2, 0.3, 0.5, 0.4));
    expect(gaps.across).toBeNull();
    // Drawn through the middle of where they overlap side to side.
    expect(gaps.down).toMatchObject({ from: 0.2, to: 0.3 });
    expect(gaps.down!.at).toBeCloseTo(0.3);
  });

  it("has no gaps at all for boxes on top of each other", () => {
    expect(gapsBetween(box(0, 0, 1, 1), box(0.2, 0.2, 0.4, 0.4))).toEqual({ across: null, down: null });
  });

  it("writes centimetres as the student's language does", () => {
    expect(formatCm(2.14, "en")).toBe("2.1 cm");
    expect(formatCm(2.14, "de")).toBe("2,1 cm");
    expect(formatCm(3, "en")).toBe("3.0 cm");
  });
});
