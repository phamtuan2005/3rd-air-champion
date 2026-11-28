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

const MAX_CELL = 2000;

/**
 * Text as table rows: copied from Excel, Google Sheets or a table in Word
 * (cells split by tabs), or written as a Markdown table (cells split by |).
 * Anything else becomes one cell per line. Rows are padded to the same width
 * and everything is cut to the limits the server holds a table to, so the
 * result can always be saved.
 */
export function parseTable(text: string): string[][] {
  let lines = text.replace(/\r\n?/g, "\n").split("\n");
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  while (lines.length > 0 && lines[0].trim() === "") lines.shift();
  if (lines.length === 0) return [[""]];

  let rows: string[][];
  if (lines.some((l) => l.includes("\t"))) {
    rows = lines.map((l) => l.split("\t"));
  } else if (lines.some((l) => l.includes("|"))) {
    // A Markdown table's |---|---| line only draws the border under the head.
    lines = lines.filter((l) => !/^\s*\|?[\s:|-]+\|?\s*$/.test(l) || !l.includes("-"));
    rows = lines.map((l) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|"));
  } else {
    rows = lines.map((l) => [l]);
  }

  const width = Math.min(MAX_COLUMNS, Math.max(...rows.map((r) => r.length)));
  return rows
    .slice(0, MAX_ROWS)
    .map((r) => Array.from({ length: width }, (_, i) => (r[i] ?? "").trim().slice(0, MAX_CELL)));
}

/**
 * Pastes a block of cells with its top-left corner at `at`, adding rows and
 * columns where it runs past the edge, the way a spreadsheet does. What falls
 * past the table's limits is left out rather than refusing the whole paste.
 */
export function pasteInto(rows: string[][], at: Cell, block: string[][]): string[][] {
  let next = rows;
  while (next.length < Math.min(MAX_ROWS, at.row + block.length)) next = withRow(next, next.length);
  while (next[0].length < Math.min(MAX_COLUMNS, at.column + block[0].length)) next = withColumn(next, next[0].length);
  return next.map((r, i) =>
    r.map((cell, j) => {
      const from = block[i - at.row]?.[j - at.column];
      return from === undefined ? cell : from;
    }),
  );
}

/**
 * The stretch of a text document's own source that a selection on screen came
 * from. The notes are drawn as Markdown, which joins lines into paragraphs and
 * turns tabs into spaces, so the selection has lost the rows and cells a table
 * needs; the source still has them. Matched ignoring whitespace. Null when the
 * selection takes in something drawn differently from how it is written (bold,
 * a heading's #), and the caller then makes do with the selection.
 */
export function fromSource(source: string, selected: string): string | null {
  const target = selected.replace(/\s+/g, "");
  if (!target) return null;
  const positions: number[] = [];
  let compact = "";
  for (let i = 0; i < source.length; i++) {
    if (/\s/.test(source[i])) continue;
    compact += source[i];
    positions.push(i);
  }
  const at = compact.indexOf(target);
  if (at === -1) return null;
  return source.slice(positions[at], positions[at + target.length - 1] + 1);
}

/**
 * The table at a new size, counted from its top-left corner: rows and columns
 * are added or taken away at the bottom and the right, the way a row and
 * column counter reads. Never below one of each, never past the limits.
 */
export function resized(rows: string[][], height: number, width: number): string[][] {
  const h = Math.min(MAX_ROWS, Math.max(1, height));
  const w = Math.min(MAX_COLUMNS, Math.max(1, width));
  return Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => rows[r]?.[c] ?? ""));
}
