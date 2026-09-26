import { z } from "zod";

// A student's own workspace for one material: what they have drawn and written
// on the document, and the boards they have built next to it (mind maps, flow
// diagrams, flashcard decks). Nothing here is generated — it is all the
// student's own work, so it costs nothing and is saved as they go.
//
// Unlike the schemas in study.ts these are never sent to Claude, so they are
// free to use .max() and friends. The limits are there because the browser
// sends the whole workspace on every save, and a runaway loop (or a crafted
// request) should not be able to fill the disk.

export const WORKSPACE_VERSION = 1;

/** The colours a student can pick. Kept to a set so they hold in dark mode too. */
export const INK_COLOURS = ["ink", "red", "blue", "green", "yellow", "purple"] as const;
export type InkColour = (typeof INK_COLOURS)[number];

const id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
const colour = z.enum(INK_COLOURS);
const text = (max: number) => z.string().max(max);
// Positions on a page are fractions of the page's WIDTH on both axes, so a mark
// stays on the same word at every zoom and aspect ratio. y can pass 1 on a
// portrait page, which is taller than it is wide.
const coordinate = z.number().finite().min(-1).max(10);
const page = z.number().int().min(0).max(5000);

export const StrokeSchema = z.object({
  id,
  kind: z.enum(["pen", "highlighter"]),
  page,
  colour,
  /** Line width, also as a fraction of the page width. */
  width: z.number().finite().positive().max(0.2),
  /** Flattened [x0, y0, x1, y1, ...], to keep a long stroke small on disk. */
  points: z.array(coordinate).max(20_000),
});

export const PageNoteSchema = z.object({
  id,
  kind: z.literal("note"),
  page,
  colour,
  x: coordinate,
  y: coordinate,
  text: text(4000),
});

/**
 * Typed text on the page itself, not on a note: a label, a line of working, a
 * formula. Markdown with maths and chemistry, like everything else in TiLearn.
 */
export const PageTextSchema = z.object({
  id,
  kind: z.literal("text"),
  page,
  colour,
  x: coordinate,
  y: coordinate,
  /** Font size as a fraction of the page width, so it scales with the page. */
  size: z.number().finite().min(0.005).max(0.2),
  text: text(4000),
});

export const AnnotationSchema = z.discriminatedUnion("kind", [StrokeSchema, PageNoteSchema, PageTextSchema]);

const position = { x: z.number().finite().min(-100_000).max(100_000), y: z.number().finite().min(-100_000).max(100_000) };

export const NODE_SHAPES = ["box", "rounded", "decision", "terminal"] as const;
export type NodeShape = (typeof NODE_SHAPES)[number];

export const BoardNodeSchema = z.object({
  id,
  ...position,
  text: text(2000),
  colour,
  shape: z.enum(NODE_SHAPES),
});

export const BoardEdgeSchema = z.object({
  id,
  from: id,
  to: id,
  label: text(200),
});

export const FlashcardSchema = z.object({
  id,
  front: text(4000),
  back: text(8000),
});

export const BOARD_KINDS = ["mindmap", "flow", "cards", "table", "paper"] as const;
export type BoardKind = (typeof BOARD_KINDS)[number];

const boardBase = { id, title: text(200) };

export const DiagramBoardSchema = z.object({
  ...boardBase,
  kind: z.enum(["mindmap", "flow"]),
  nodes: z.array(BoardNodeSchema).max(1000),
  edges: z.array(BoardEdgeSchema).max(3000),
});

export const CardsBoardSchema = z.object({
  ...boardBase,
  kind: z.literal("cards"),
  cards: z.array(FlashcardSchema).max(2000),
});

export const TableBoardSchema = z.object({
  ...boardBase,
  kind: z.literal("table"),
  /** Every row has the same number of cells; tidyWorkspace pads any that do not. */
  rows: z.array(z.array(text(2000)).min(1).max(30)).min(1).max(300),
  /** Whether the first row is a heading row. */
  header: z.boolean(),
});

/** The ruling on a paper board, like the paper in a school exercise book. */
export const PAPER_PATTERNS = ["blank", "lines", "squares", "dots"] as const;
export type PaperPattern = (typeof PAPER_PATTERNS)[number];

export const PaperBoardSchema = z.object({
  ...boardBase,
  kind: z.literal("paper"),
  pattern: z.enum(PAPER_PATTERNS),
  /** A4 pages, written on with the same pens as the document. */
  pages: z.number().int().min(1).max(200),
  annotations: z.array(AnnotationSchema).max(5000),
});

export const BoardSchema = z.discriminatedUnion("kind", [DiagramBoardSchema, CardsBoardSchema, TableBoardSchema, PaperBoardSchema]);

export const WorkspaceSchema = z.object({
  version: z.literal(WORKSPACE_VERSION),
  annotations: z.array(AnnotationSchema).max(5000),
  /**
   * The student's edited copy of pasted or text-file notes, or null while they
   * have not changed it. The original stays as it was uploaded, because that is
   * what the summary and quiz were made from.
   */
  editedText: text(400_000).nullable(),
  boards: z.array(BoardSchema).max(50),
});

export type Stroke = z.infer<typeof StrokeSchema>;
export type PageNote = z.infer<typeof PageNoteSchema>;
export type PageText = z.infer<typeof PageTextSchema>;
export type Annotation = z.infer<typeof AnnotationSchema>;

/** A pen or highlighter line, as opposed to a note or a text box placed at a point. */
export function isStroke(annotation: Annotation): annotation is Stroke {
  return annotation.kind === "pen" || annotation.kind === "highlighter";
}
export type BoardNode = z.infer<typeof BoardNodeSchema>;
export type BoardEdge = z.infer<typeof BoardEdgeSchema>;
export type Flashcard = z.infer<typeof FlashcardSchema>;
export type DiagramBoard = z.infer<typeof DiagramBoardSchema>;
export type CardsBoard = z.infer<typeof CardsBoardSchema>;
export type TableBoard = z.infer<typeof TableBoardSchema>;
export type PaperBoard = z.infer<typeof PaperBoardSchema>;
export type Board = z.infer<typeof BoardSchema>;
export type Workspace = z.infer<typeof WorkspaceSchema>;

export interface SavedWorkspace extends Workspace {
  updatedAt: string;
}

/** The counts the home page shows for a material's notes. */
export interface WorkspaceSummary {
  updatedAt: string;
  /** Pen and highlighter strokes. */
  marks: number;
  /** Sticky notes on the pages. */
  notes: number;
  /** Text boxes typed on the pages. Missing from summaries saved before they existed. */
  texts?: number;
  boards: Record<BoardKind, number>;
  /** Whether the student has their own edited copy of the notes. */
  edited: boolean;
}

export function summariseWorkspace(workspace: Workspace, updatedAt: string): WorkspaceSummary {
  const boards = Object.fromEntries(BOARD_KINDS.map((kind) => [kind, 0])) as Record<BoardKind, number>;
  for (const board of workspace.boards) boards[board.kind]++;
  return {
    updatedAt,
    marks: workspace.annotations.filter(isStroke).length,
    notes: workspace.annotations.filter((a) => a.kind === "note").length,
    texts: workspace.annotations.filter((a) => a.kind === "text").length,
    boards,
    edited: workspace.editedText !== null,
  };
}

export function emptyWorkspace(): Workspace {
  return { version: WORKSPACE_VERSION, annotations: [], editedText: null, boards: [] };
}

// An odd count means a stroke lost half a point somewhere.
const wholeStrokes = (annotations: Annotation[]) =>
  annotations.filter((a) => !isStroke(a) || (a.points.length >= 2 && a.points.length % 2 === 0));

/**
 * Puts right what the client should never send but a save cut off halfway,
 * or two tabs editing at once, could: an edge whose box is gone (the board
 * would draw a line to (0, 0)), a table row shorter than the others (the
 * columns would shift under it), or ink on a paper page that was removed.
 */
export function tidyWorkspace(workspace: Workspace): Workspace {
  const boards = workspace.boards.map((board): Board => {
    switch (board.kind) {
      case "cards":
        return board;
      case "table": {
        const width = Math.max(...board.rows.map((r) => r.length));
        return { ...board, rows: board.rows.map((r) => (r.length === width ? r : [...r, ...Array<string>(width - r.length).fill("")])) };
      }
      case "paper":
        return { ...board, annotations: wholeStrokes(board.annotations).filter((a) => a.page < board.pages) };
      default: {
        const ids = new Set(board.nodes.map((n) => n.id));
        return { ...board, edges: board.edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to) };
      }
    }
  });
  return { ...workspace, annotations: wholeStrokes(workspace.annotations), boards };
}
