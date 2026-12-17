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

/** The named colours a student can pick. Each has a light and a dark version, so they hold in dark mode too. */
// In picker order, round the rainbow. Saved marks store the NAME, so the order
// can change freely; a name must never be renamed or removed, or every mark
// already drawn in it fails to load.
export const INK_COLOURS = [
  "ink", "grey", "red", "orange", "yellow", "green", "teal", "sky", "blue", "purple", "pink", "brown",
] as const;
export type NamedInk = (typeof INK_COLOURS)[number];

// Or any colour at all, from the colour wheel or a typed hex code. Stored as
// lowercase #rrggbb and nothing looser, so one colour is always one string and
// the field cannot carry arbitrary text. A custom colour is the same on a page
// and on a board in either theme: the student chose that exact colour.
export type HexColour = `#${string}`;
export type InkColour = NamedInk | HexColour;
export const HEX_COLOUR = /^#[0-9a-f]{6}$/;

export const isNamedInk = (c: string): c is NamedInk => (INK_COLOURS as readonly string[]).includes(c);

const id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
const colour = z.union([
  z.enum(INK_COLOURS),
  z.custom<HexColour>((v) => typeof v === "string" && HEX_COLOUR.test(v), "Not a colour"),
]);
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

// The same limits as a table board's rows, so the table helpers in the client
// (adding rows, pasting from a spreadsheet) work on both without going over.
const tableRows = z.array(z.array(text(2000)).min(1).max(30)).min(1).max(300);

/**
 * A table drawn on the page itself, among the student's handwriting: a results
 * table, a quick comparison. Its columns share the width equally. Cells take
 * maths like a text box does.
 */
export const PageTableSchema = z.object({
  id,
  kind: z.literal("table"),
  page,
  /** The colour of its lines and words. */
  colour,
  x: coordinate,
  y: coordinate,
  /** As a fraction of the page width, like every other position on a page. */
  width: z.number().finite().min(0.05).max(2),
  /** Font size as a fraction of the page width, like a text box's. */
  size: z.number().finite().min(0.005).max(0.2),
  rows: tableRows,
});

/**
 * A graph on the page: functions the student typed ("y = x^2 - 3x"), drawn
 * on axes. Saved as what was typed, not as the lines drawn, so it can be
 * opened and changed later. The client reads the text with its own maths
 * reader and never runs it as code.
 */
export const GRAPH_FUNCTIONS = 4;
const graphLimit = z.number().finite().min(-1e6).max(1e6);
export const PageGraphSchema = z.object({
  id,
  kind: z.literal("graph"),
  page,
  /** The colour of the axes and their numbers; each curve has its own. */
  colour,
  x: coordinate,
  y: coordinate,
  /** As fractions of the page width, like every other position on a page. */
  width: z.number().finite().min(0.1).max(2),
  height: z.number().finite().min(0.05).max(2),
  functions: z.array(z.object({ expression: text(200), colour })).min(1).max(GRAPH_FUNCTIONS),
  xMin: graphLimit,
  xMax: graphLimit,
  /** Both null when the graph fits its height to the curves (Auto). */
  yMin: graphLimit.nullable(),
  yMax: graphLimit.nullable(),
  grid: z.boolean(),
});

// The characters SMILES uses, and nothing that could close an attribute or a
// tag: the client draws it, but the field should not be able to carry anything else.
export const SMILES = /^[A-Za-z0-9@+\-[\]()=#$:/\\.%*]{1,2000}$/;
export const MOLECULE_STYLES = ["skeletal", "lewis", "condensed"] as const;

/**
 * A molecule on the page, drawn from the name the student typed
 * ("propan-2-ol"). The name is turned into a structure by a name parser on
 * the server (see server/src/molecules.ts), never by Claude: a made-up
 * structure would teach the wrong chemistry. Saved with the structure it
 * came back as (SMILES), so it draws again without asking anyone.
 */
export const PageMoleculeSchema = z.object({
  id,
  kind: z.literal("molecule"),
  page,
  /** The colour of its bonds and carbon skeleton; O, N and the rest keep theirs. */
  colour,
  x: coordinate,
  y: coordinate,
  /** As a fraction of the page width, like every other position on a page. */
  width: z.number().finite().min(0.05).max(2),
  name: text(300),
  /** Empty until a name has been looked up. */
  smiles: z.union([z.literal(""), z.string().regex(SMILES)]),
  /**
   * How it is drawn: skeletal (lines), lewis (every atom and the lone pairs)
   * or condensed ("simplified Lewis": CH₃—CH₂—OH). Defaults to skeletal for
   * a molecule saved before there was a choice.
   */
  style: z.enum(MOLECULE_STYLES).default("skeletal"),
});

/** What the server answers for a name: its structure, and where that came from. */
export interface MoleculeLookup {
  smiles: string;
  /** opsin: read as an IUPAC name. pubchem: found as a common name ("aspirin"). */
  source: "opsin" | "pubchem";
  /**
   * The name the structure was found under, when it is not what was typed:
   * the English for a German name, or PubChem's IUPAC name for a common one.
   * Shown to the student, so what was drawn can always be checked.
   */
  readAs: string | null;
}

export const AnnotationSchema = z.discriminatedUnion("kind", [StrokeSchema, PageNoteSchema, PageTextSchema, PageTableSchema, PageGraphSchema, PageMoleculeSchema]);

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
  rows: tableRows,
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
export type PageTable = z.infer<typeof PageTableSchema>;
export type PageGraph = z.infer<typeof PageGraphSchema>;
export type PageMolecule = z.infer<typeof PageMoleculeSchema>;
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
  // Tables and graphs drawn on a document's pages. Optional like texts, as
  // summaries saved before them have neither; without them a document marked
  // up only with tables or graphs showed as having nothing on it.
  tables?: number;
  graphs?: number;
  /** Optional like tables and graphs: summaries saved before molecules have none. */
  molecules?: number;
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
    tables: workspace.annotations.filter((a) => a.kind === "table").length,
    graphs: workspace.annotations.filter((a) => a.kind === "graph").length,
    molecules: workspace.annotations.filter((a) => a.kind === "molecule").length,
    boards,
    edited: workspace.editedText !== null,
  };
}

export function emptyWorkspace(): Workspace {
  return { version: WORKSPACE_VERSION, annotations: [], editedText: null, boards: [] };
}

// A row shorter than the others would shift the columns under it.
const evenRows = (rows: string[][]) => {
  const width = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => (r.length === width ? r : [...r, ...Array<string>(width - r.length).fill("")]));
};

// An odd count means a stroke lost half a point somewhere.
const wholeStrokes = (annotations: Annotation[]) =>
  annotations
    .filter((a) => !isStroke(a) || (a.points.length >= 2 && a.points.length % 2 === 0))
    .map((a) => (a.kind === "table" ? { ...a, rows: evenRows(a.rows) } : a.kind === "graph" ? autoOrBoth(a) : a));

// A graph's y range is Auto (both null) or two numbers. With only one of them
// set, the graph draws as Auto while its settings show a blank "from" or "to"
// box for a number that is not there, so a half-set range counts as Auto.
const autoOrBoth = (graph: PageGraph): PageGraph =>
  (graph.yMin === null) === (graph.yMax === null) ? graph : { ...graph, yMin: null, yMax: null };

/**
 * Puts right what the client should never send but a save cut off halfway,
 * or two tabs editing at once, could: an edge whose box is gone (the board
 * would draw a line to (0, 0)), a table row shorter than the others (the
 * columns would shift under it), ink on a paper page that was removed, or a
 * graph with only one end of its y range.
 */
export function tidyWorkspace(workspace: Workspace): Workspace {
  const boards = workspace.boards.map((board): Board => {
    switch (board.kind) {
      case "cards":
        return board;
      case "table":
        return { ...board, rows: evenRows(board.rows) };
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
