import type { Annotation } from "@tilearn/shared";
import { describe, expect, it } from "vitest";
import { boundsOf, edgeNear, insidePolygon, lassoPicks, moved, projectOnto, rulerEdges, snapAngle } from "./geometry";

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
