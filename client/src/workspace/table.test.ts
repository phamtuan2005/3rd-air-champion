import { describe, expect, it } from "vitest";
import { MAX_COLUMNS, emptyTable, nextCell, withCell, withColumn, withRow, withoutColumn, withoutRow } from "./table";

describe("table boards", () => {
  const t = [
    ["a", "b"],
    ["c", "d"],
  ];

  it("adds a whole row or column where asked, so every row stays the same length", () => {
    expect(withRow(t, 1)).toEqual([["a", "b"], ["", ""], ["c", "d"]]);
    expect(withColumn(t, 0)).toEqual([["", "a", "b"], ["", "c", "d"]]);
  });

  it("removes rows and columns but never the last one", () => {
    expect(withoutRow(t, 0)).toEqual([["c", "d"]]);
    expect(withoutColumn([["only"]], 0)).toEqual([["only"]]);
    expect(withoutRow([["x", "y"]], 0)).toEqual([["x", "y"]]);
  });

  it("stops at the limits the server holds it to", () => {
    const wide = emptyTable(1, MAX_COLUMNS);
    expect(withColumn(wide, 0)).toBe(wide);
  });

  it("changes one cell and leaves the rest alone", () => {
    expect(withCell(t, { row: 1, column: 0 }, "x")).toEqual([["a", "b"], ["x", "d"]]);
  });

  it("tabs along the row and onto the next, and asks for a new row after the last cell", () => {
    expect(nextCell(t, { row: 0, column: 1 })).toEqual({ row: 1, column: 0 });
    expect(nextCell(t, { row: 1, column: 0 }, true)).toEqual({ row: 0, column: 1 });
    expect(nextCell(t, { row: 1, column: 1 })).toBeNull();
    expect(nextCell(t, { row: 0, column: 0 }, true)).toEqual({ row: 0, column: 0 });
  });
});
