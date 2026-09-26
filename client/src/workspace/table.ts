// Rows and columns of a table board. Every row always has the same number of
// cells, so these add and remove whole rows and columns, never single cells.

export const MAX_ROWS = 300;
export const MAX_COLUMNS = 30;

export interface Cell {
  row: number;
  column: number;
}

export function emptyTable(rows = 3, columns = 3): string[][] {
  return Array.from({ length: rows }, () => Array<string>(columns).fill(""));
}

/** A blank row, inserted before `at` (at the end when `at` is the row count). */
export function withRow(rows: string[][], at: number): string[][] {
  if (rows.length >= MAX_ROWS) return rows;
  const blank = Array<string>(rows[0]?.length ?? 1).fill("");
  return [...rows.slice(0, at), blank, ...rows.slice(at)];
}

export function withColumn(rows: string[][], at: number): string[][] {
  if ((rows[0]?.length ?? 0) >= MAX_COLUMNS) return rows;
  return rows.map((r) => [...r.slice(0, at), "", ...r.slice(at)]);
}

/** The last row or column stays: a table with no cells has nowhere to type. */
export function withoutRow(rows: string[][], at: number): string[][] {
  return rows.length <= 1 ? rows : rows.filter((_, i) => i !== at);
}

export function withoutColumn(rows: string[][], at: number): string[][] {
  return (rows[0]?.length ?? 0) <= 1 ? rows : rows.map((r) => r.filter((_, i) => i !== at));
}

export function withCell(rows: string[][], { row, column }: Cell, text: string): string[][] {
  return rows.map((r, i) => (i === row ? r.map((c, j) => (j === column ? text : c)) : r));
}

/**
 * Where Tab (or Shift+Tab) goes from a cell: along the row, then onto the next
 * one. Tab from the very last cell answers null, meaning "add a row", the way
 * it does in a word processor's table.
 */
export function nextCell(rows: string[][], { row, column }: Cell, backwards = false): Cell | null {
  const width = rows[0].length;
  const index = row * width + column + (backwards ? -1 : 1);
  if (index < 0) return { row: 0, column: 0 };
  if (index >= rows.length * width) return null;
  return { row: Math.floor(index / width), column: index % width };
}
