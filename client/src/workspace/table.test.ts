import { describe, expect, it } from "vitest";
import { MAX_COLUMNS, emptyTable, fromSource, nextCell, parseTable, pasteInto, resized, withCell, withColumn, withRow, withoutColumn, withoutRow } from "./table";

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

describe("tables from pasted or selected text", () => {
  it("splits cells copied from a spreadsheet on tabs, and pads short rows", () => {
    expect(parseTable("Name\tSymbol\r\nVoltage\tU\r\nCurrent\r\n")).toEqual([
      ["Name", "Symbol"],
      ["Voltage", "U"],
      ["Current", ""],
    ]);
  });

  it("reads a Markdown table and drops the line under its head", () => {
    expect(parseTable("| a | b |\n|---|:-:|\n| 1 | 2 |")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("makes one cell per line of plain text", () => {
    expect(parseTable("\nfirst\nsecond\n\n")).toEqual([["first"], ["second"]]);
  });

  it("keeps to the limits the server holds a table to", () => {
    const wide = Array.from({ length: MAX_COLUMNS + 5 }, (_, i) => `c${i}`).join("\t");
    expect(parseTable(wide)[0]).toHaveLength(MAX_COLUMNS);
    expect(parseTable("x".repeat(3000))[0][0]).toHaveLength(2000);
  });

  it("pastes over the cells from the one clicked, growing the table past its edge", () => {
    const t = [
      ["a", "b"],
      ["c", "d"],
    ];
    expect(pasteInto(t, { row: 1, column: 1 }, [["x", "y"], ["z", "w"]])).toEqual([
      ["a", "b", ""],
      ["c", "x", "y"],
      ["", "z", "w"],
    ]);
  });
});

describe("finding a selection in the notes it was made from", () => {
  const notes = "Intro line.\n\nElement\tSymbol\nSodium\tNa\nChlorine\tCl\n\nThe end.";

  it("gives back the lines and tabs the drawn notes had lost", () => {
    expect(fromSource(notes, "Element Symbol Sodium Na Chlorine Cl")).toBe("Element\tSymbol\nSodium\tNa\nChlorine\tCl");
  });

  it("answers null for text the notes do not hold as written", () => {
    expect(fromSource("Some **bold** words", "Some bold words")).toBeNull();
    expect(fromSource(notes, "   ")).toBeNull();
  });
});

describe("the row and column counters", () => {
  const t = [
    ["a", "b"],
    ["c", "d"],
  ];

  it("adds and takes away at the bottom and the right, keeping what is left", () => {
    expect(resized(t, 3, 2)).toEqual([["a", "b"], ["c", "d"], ["", ""]]);
    expect(resized(t, 2, 1)).toEqual([["a"], ["c"]]);
  });

  it("never goes below one row and one column, or past the limits", () => {
    expect(resized(t, 0, 0)).toEqual([["a"]]);
    expect(resized(t, 1, MAX_COLUMNS + 3)[0]).toHaveLength(MAX_COLUMNS);
  });
});
