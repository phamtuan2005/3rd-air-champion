import { isStroke, type Annotation, type InkColour, type PageGraph, type PageMolecule, type PageNote, type PageTable, type PageText } from "@tilearn/shared";
import { ChevronDown, ChevronUp, GripVertical, Move, StickyNote, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent as ReactClipboardEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "../i18n";
import { Rich } from "../components/Rich";
import { ICON_STROKE } from "../icons";
import {
  GRID_STEP,
  addPoint,
  aligned,
  boundsOf,
  edgeNear,
  formatCm,
  gapsBetween,
  lassoPicks,
  moved,
  newId,
  projectOnto,
  round,
  strokePath,
  touchesStroke,
  type Bounds,
  type Edge,
} from "./geometry";
import { ColourPicker } from "./ColourPicker";
import { pageInk } from "./colour";
import { cleanShape } from "./shapes";
import { GraphView, graphIsEmpty, newGraph } from "./GraphView";
import { MoleculeView, moleculeIsEmpty, newMolecule } from "./MoleculeView";
import { MathEditor, MathPalette } from "./MathEditor";
import { insertSnippet, type Snippet } from "./mathInput";
import { MAX_COLUMNS, MAX_ROWS, emptyTable, nextCell, parseTable, pasteInto, resized, withCell, withRow, type Cell } from "./table";

export type Tool = "select" | "hand" | "pen" | "highlighter" | "note" | "text" | "table" | "graph" | "molecule" | "eraser" | "lasso";

// Text sizes as fractions of the page width. On A4, medium comes out at about
// the size of printed body text.
export const TEXT_SIZES = { small: 0.016, medium: 0.022, large: 0.032 } as const;

// The stops on the size slider, as fractions of the page width. Each tool
// starts where its one fixed width used to be: a fine pen line (0.0025) and a
// highlighter about as tall as a line of body text on an A4 page (0.02).
// Stops rather than a smooth slider, so "the third size" is the same line
// every time a student comes back to it.
export const PEN_SIZES = {
  pen: [0.001, 0.0015, 0.002, 0.0025, 0.0035, 0.005, 0.007, 0.009, 0.012, 0.016],
  highlighter: [0.008, 0.01, 0.012, 0.015, 0.018, 0.02, 0.025, 0.03, 0.04, 0.05],
} as const;
export const START_PEN_SIZES = { pen: 3, highlighter: 5 };
const ERASER_RADIUS = 0.012;
// How long the pen has to stay still to tidy a stroke into a shape, and how
// far (screen pixels) it may tremble and still count as still. Half a second
// is long enough not to catch a quick pause mid-word, and short enough to feel
// like an answer. Untested with students yet: adjust if it fires by accident.
const HOLD_MS = 500;
const HOLD_SLOP = 4;
// A new table on the page: three by three, half the page wide.
const TABLE_WIDTH = 0.5;
// A table's text size is stored as a fraction of the page width, but shown in
// points as on an A4 sheet (595pt wide), the numbers students know from Word:
// the medium text size comes out at 13. On a page of another width the points
// are A4's, scaled with the page like everything else on it.
const POINTS_PER_PAGE_WIDTH = 595;
const MIN_POINTS = 6;
const MAX_POINTS = 48;

/**
 * Moves a text box or a table with the pointer: by a table's handle, or by
 * the thing itself with the hand tool. Like everything on a page, positions
 * are fractions of the page width, so `element` must sit straight on the page
 * layer. One drag is one undo step.
 *
 * With `onTap`, the same press can be either: nothing moves until the pointer
 * has gone a few pixels, and letting go before that is a tap. A molecule uses
 * this so it can be dragged straight away with the select tool and still open
 * on a tap, without picking the hand tool first.
 */
export function dragOnPage(
  event: ReactPointerEvent<HTMLElement>,
  element: HTMLElement,
  item: { x: number; y: number },
  aspect: number,
  onMove: (x: number, y: number, gesture: string) => void,
  onTap?: () => void,
) {
  if (event.button !== 0) return;
  event.preventDefault();
  // Or the hand tool's own drag would scroll the page along with it.
  event.stopPropagation();
  const target = event.currentTarget;
  target.setPointerCapture(event.pointerId);
  const page = element.parentElement!.getBoundingClientRect();
  const from = { x: event.clientX, y: event.clientY };
  const gesture = `move-${newId()}`;
  let moving = !onTap;
  const move = (e: PointerEvent) => {
    if (!moving && Math.hypot(e.clientX - from.x, e.clientY - from.y) < TAP_SLOP) return;
    moving = true;
    const [x, y] = keptOnPage(item.x + (e.clientX - from.x) / page.width, item.y + (e.clientY - from.y) / page.width, aspect);
    onMove(x, y, gesture);
  };
  const up = (e: PointerEvent) => {
    target.removeEventListener("pointermove", move);
    target.removeEventListener("pointerup", up);
    target.removeEventListener("pointercancel", up);
    if (!moving && e.type === "pointerup") onTap?.();
  };
  target.addEventListener("pointermove", move);
  target.addEventListener("pointerup", up);
  target.addEventListener("pointercancel", up);
}

// How far (screen pixels) a press can wander and still count as a tap.
const TAP_SLOP = 4;

// A corner never goes past the left or top edge of the page, and never so far
// right or down that the thing could not be got back.
function keptOnPage(x: number, y: number, aspect: number): [number, number] {
  return [round(Math.min(Math.max(0, x), 1 - 0.05)), round(Math.min(Math.max(0, y), aspect - 0.02))];
}

// Where the student dragged the table bar to, in pixels from its usual place.
// Their own taste rather than their work, so it lives in the browser.
const BAR_OFFSET_KEY = "tilearn.tableBar.offset";
function storedBarOffset(): { x: number; y: number } {
  try {
    const value = JSON.parse(localStorage.getItem(BAR_OFFSET_KEY) ?? "null");
    if (Number.isFinite(value?.x) && Number.isFinite(value?.y)) return { x: value.x, y: value.y };
  } catch {
    // Unreadable or blocked: the usual place.
  }
  return { x: 0, y: 0 };
}
function storeBarOffset(offset: { x: number; y: number }) {
  try {
    localStorage.setItem(BAR_OFFSET_KEY, JSON.stringify(offset));
  } catch {
    // Not remembered, but it still moves for this visit.
  }
}
// How close to the ruler, in screen pixels, a pen has to touch down to follow it.
const RULER_REACH = 28;

export interface InkProps {
  tool: Tool;
  /** Text boxes, tables and notes snap into line with each other and the grid. */
  align: boolean;
  /**
   * While measuring: what has been tapped so far (up to two), how many
   * centimetres a page width is, and what a tap picks (null for empty page).
   */
  measure: { ids: string[]; cmPerPage: number; onPick: (id: string | null) => void } | null;
  colour: InkColour;
  /** Line width for the pen or highlighter, from the size slider. */
  penWidth: number;
  onAdd: (annotation: Annotation) => void;
  onErase: (ids: string[], gesture: string) => void;
  /** Swaps in changed versions of existing marks: a lasso move or recolour. */
  onReplace: (changed: Annotation[], gesture: string) => void;
  onNoteChange: (note: PageNote, gesture: string) => void;
  onNoteDelete: (id: string) => void;
  /** Called after a note is placed, so the toolbar can drop back to selecting. */
  onNotePlaced: () => void;
  /** The ruler's two edges in screen pixels while it is out, else null. */
  rulerEdges: () => Edge[] | null;
}

interface Props extends InkProps {
  page: number;
  /** Height over width. */
  aspect: number;
  annotations: Annotation[];
}

/**
 * The see-through layer over one page that takes the pen, the highlighter,
 * the eraser, the lasso and sticky notes. Everything is stored in fractions of
 * the page width, so marks stay on the same words at every zoom.
 */
export function InkLayer({
  page,
  aspect,
  annotations,
  tool,
  align,
  measure,
  colour,
  penWidth,
  onAdd,
  onErase,
  onReplace,
  onNoteChange,
  onNoteDelete,
  onNotePlaced,
  rulerEdges,
}: Props) {
  const { t, language } = useLanguage();
  const layer = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [live, setLive] = useState<number[] | null>(null);
  const livePoints = useRef<number[] | null>(null);
  const gesture = useRef<string | null>(null);
  // The ruler edge this stroke is following, fixed when the pen touches down.
  const guide = useRef<Edge | null>(null);
  // Holding the pen still at the end of a stroke tidies it into a clean shape
  // (see shapes.ts). Where the pen last stopped, the timer running from then,
  // and whether this stroke has already been tidied.
  const hold = useRef<{ x: number; y: number; timer: number; snapped: boolean } | null>(null);
  const [openNote, setOpenNote] = useState<string | null>(null);
  const [openText, setOpenText] = useState<string | null>(null);
  const [openTable, setOpenTable] = useState<string | null>(null);
  const [openGraph, setOpenGraph] = useState<string | null>(null);
  const [openMolecule, setOpenMolecule] = useState<string | null>(null);

  // The lasso: the loop being drawn, what it caught, and a move in progress.
  const [loop, setLoop] = useState<number[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const dragging = useRef<{ x: number; y: number; originals: Annotation[]; left: number; top: number } | null>(null);

  const strokes = annotations.filter(isStroke);
  const notes = annotations.filter((a): a is PageNote => a.kind === "note");
  const texts = annotations.filter((a): a is PageText => a.kind === "text");
  const tables = annotations.filter((a): a is PageTable => a.kind === "table");
  const graphs = annotations.filter((a): a is PageGraph => a.kind === "graph");
  const molecules = annotations.filter((a): a is PageMolecule => a.kind === "molecule");
  const chosen = annotations.filter((a) => picked.includes(a.id));
  const box = boundsOf(chosen);
  // In select and hand mode the layer lets clicks through, so the text
  // underneath can be selected, or the page dragged.
  const catches = (tool !== "select" && tool !== "hand") || !!measure;

  // ---- Measuring ------------------------------------------------------------

  // Text boxes, tables and notes are measured by where they really are on
  // screen. boundsOf only guesses a text box's width from its letters, which
  // is fine for a lasso's box but would give a student a wrong distance.
  function boxOf(id: string): Bounds | null {
    const el = layer.current?.querySelector(`[data-annotation="${id}"]`);
    const page = svg.current?.getBoundingClientRect();
    if (el && page) {
      const r = el.getBoundingClientRect();
      return {
        left: (r.left - page.left) / page.width,
        top: (r.top - page.top) / page.width,
        right: (r.right - page.left) / page.width,
        bottom: (r.bottom - page.top) / page.width,
      };
    }
    const mark = annotations.find((a) => a.id === id);
    return mark ? boundsOf([mark]) : null;
  }

  // What a tap while measuring lands on: the topmost text box, table or note,
  // else a stroke within an eraser's reach, else nothing.
  function measureHit(clientX: number, clientY: number, x: number, y: number): string | null {
    const placed = [...(layer.current?.querySelectorAll<HTMLElement>("[data-annotation]") ?? [])].reverse();
    for (const el of placed) {
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) return el.dataset.annotation ?? null;
    }
    return [...strokes].reverse().find((s) => touchesStroke(s, x, y, ERASER_RADIUS))?.id ?? null;
  }

  // Measured once React has drawn them, and again whenever they change.
  const measureIds = measure?.ids;
  const [measuredBoxes, setMeasuredBoxes] = useState<Bounds[]>([]);
  useLayoutEffect(() => {
    const here = (measureIds ?? []).filter((id) => annotations.some((a) => a.id === id));
    const boxes = here.map(boxOf).filter((b): b is Bounds => !!b);
    // Every stroke drawn changes `annotations`; a fresh empty array each time
    // would re-render the whole page once more per stroke for nothing.
    setMeasuredBoxes((current) => (boxes.length === 0 && current.length === 0 ? current : boxes));
    // boxOf reads the DOM and `annotations`, both current when this runs.
  }, [measureIds, annotations]);
  const gaps = measuredBoxes.length === 2 ? gapsBetween(measuredBoxes[0], measuredBoxes[1]) : null;
  const cm = (pageUnits: number) => formatCm(pageUnits * (measure?.cmPerPage ?? 0), language);

  // A shape wait still running when the page goes away must not fire into it.
  useEffect(() => () => {
    if (hold.current) clearTimeout(hold.current.timer);
  }, []);

  // A selection belongs to the lasso: picking another tool lets it go.
  useEffect(() => {
    if (tool !== "lasso") setPicked([]);
  }, [tool]);

  // Delete or Backspace removes what the lasso caught.
  useEffect(() => {
    if (picked.length === 0) return;
    const onKey = (event: KeyboardEvent) => {
      // The listener is on the window, so it hears keys meant for anything.
      // It used to erase the lassoed ink when Delete took a node off a mind
      // map on the other side (which had already used the key), or while a
      // presentation covered the page. Like Ctrl+Z, it now only acts for the
      // pane the pointer is over or the focus is in.
      if (event.defaultPrevented) return;
      if ((event.target as HTMLElement).closest?.("textarea, input, select, [contenteditable]")) return;
      const own = layer.current;
      if (!own || own.closest("[inert]")) return;
      const pane = own.closest(".doc-pane") ?? own;
      if (!pane.matches(":hover") && !pane.contains(document.activeElement)) return;
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        onErase(picked, newId());
        setPicked([]);
      } else if (event.key === "Escape") {
        setPicked([]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked, onErase]);

  // Where a text box, table or note goes when put at (x, y): as it is, or
  // with auto-align on, in line with the others on the page or the grid.
  // Handwriting is left out of what it lines up with: a stroke has no corner
  // anyone would mean to line up with.
  function place(x: number, y: number, except: string[] = []): [number, number] {
    if (!align) return [round(x), round(y)];
    const others = annotations.filter((a) => !isStroke(a) && !except.includes(a.id)) as (PageNote | PageText | PageTable | PageGraph | PageMolecule)[];
    return keptOnPage(...aligned(x, y, others), aspect);
  }

  function toPage(clientX: number, clientY: number): [number, number] {
    const rect = svg.current!.getBoundingClientRect();
    return [(clientX - rect.left) / rect.width, (clientY - rect.top) / rect.width];
  }

  // Where the pen is, pulled onto the ruler's edge when it is following one.
  function pointAt(event: { clientX: number; clientY: number }): [number, number] {
    if (guide.current) {
      const p = projectOnto(event.clientX, event.clientY, guide.current);
      return toPage(p.x, p.y);
    }
    return toPage(event.clientX, event.clientY);
  }

  // (Re)starts the wait each time the pen moves more than a tremble. A stroke
  // along the ruler is already straight, and is left to the ruler.
  function holdFrom(clientX: number, clientY: number) {
    const h = hold.current;
    if (h?.snapped || guide.current) return;
    if (h && Math.hypot(clientX - h.x, clientY - h.y) < HOLD_SLOP) return;
    if (h) clearTimeout(h.timer);
    hold.current = {
      x: clientX,
      y: clientY,
      snapped: false,
      timer: window.setTimeout(() => {
        const shape = livePoints.current && cleanShape(livePoints.current);
        if (!shape || !hold.current) return;
        hold.current.snapped = true;
        livePoints.current = shape;
        setLive(shape);
      }, HOLD_MS),
    };
  }

  function erase(x: number, y: number) {
    const hit = strokes.filter((s) => touchesStroke(s, x, y, ERASER_RADIUS)).map((s) => s.id);
    if (hit.length) onErase(hit, gesture.current!);
  }

  function down(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || !catches) return;
    event.preventDefault();
    const [x, y] = toPage(event.clientX, event.clientY);
    if (measure) {
      // Or the hand tool underneath would start dragging the page.
      event.stopPropagation();
      measure.onPick(measureHit(event.clientX, event.clientY, x, y));
      return;
    }
    // Where a text box, table or note placed by this tap goes.
    const [placeX, placeY] = place(x, y);
    if (tool === "text") {
      // With a text box open, a tap on the page puts it away rather than
      // starting another one straight underneath.
      if (openText) {
        setOpenText(null);
        return;
      }
      const box: PageText = { id: newId(), kind: "text", page, colour, x: placeX, y: placeY, size: TEXT_SIZES.medium, text: "" };
      onAdd(box);
      setOpenText(box.id);
      return;
    }
    if (tool === "table") {
      if (openTable) {
        setOpenTable(null);
        return;
      }
      // Half the page wide, or up to the right margin when placed further over,
      // so it never starts off the edge of the page.
      const width = round(Math.max(0.15, Math.min(TABLE_WIDTH, 0.97 - placeX)));
      const table: PageTable = { id: newId(), kind: "table", page, colour, x: placeX, y: placeY, width, size: TEXT_SIZES.medium, rows: emptyTable() };
      onAdd(table);
      setOpenTable(table.id);
      // One table at a time: back to selecting, like a sticky note.
      onNotePlaced();
      return;
    }
    if (tool === "graph") {
      if (openGraph) {
        setOpenGraph(null);
        return;
      }
      const graph = newGraph(newId(), page, placeX, placeY, colour);
      onAdd(graph);
      setOpenGraph(graph.id);
      // One graph at a time: back to selecting, like a table.
      onNotePlaced();
      return;
    }
    if (tool === "molecule") {
      if (openMolecule) {
        setOpenMolecule(null);
        return;
      }
      const molecule = newMolecule(newId(), page, placeX, placeY, colour);
      onAdd(molecule);
      setOpenMolecule(molecule.id);
      // One at a time, like a graph.
      onNotePlaced();
      return;
    }
    if (tool === "note") {
      const note: PageNote = { id: newId(), kind: "note", page, colour: colour, x: placeX, y: placeY, text: "" };
      onAdd(note);
      setOpenNote(note.id);
      onNotePlaced();
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = newId();
    if (tool === "eraser") {
      erase(x, y);
      return;
    }
    if (tool === "lasso") {
      // Pressing inside what is already caught picks it up to move; anywhere
      // else starts a new loop.
      if (box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) {
        dragging.current = { x, y, originals: chosen, left: box.left, top: box.top };
      } else {
        setPicked([]);
        setLoop([round(x), round(y)]);
      }
      return;
    }
    const edges = rulerEdges();
    guide.current = edges && edgeNear(event.clientX, event.clientY, edges, RULER_REACH);
    const [px, py] = pointAt(event);
    livePoints.current = addPoint([], px, py);
    setLive(livePoints.current);
    holdFrom(event.clientX, event.clientY);
  }

  function move(event: ReactPointerEvent<SVGSVGElement>) {
    if (!gesture.current) return;
    if (tool === "lasso") {
      const [x, y] = toPage(event.clientX, event.clientY);
      const drag = dragging.current;
      if (drag) {
        // With auto-align on, the corner of what was caught goes where a
        // single text box would, and everything in it moves by the same.
        const [left, top] = align
          ? place(drag.left + x - drag.x, drag.top + y - drag.y, picked)
          : [drag.left + x - drag.x, drag.top + y - drag.y];
        onReplace(
          drag.originals.map((a) => moved(a, left - drag.left, top - drag.top)),
          gesture.current,
        );
      }
      else setLoop((current) => current && addPoint(current, x, y, 0.004));
      return;
    }
    // Once tidied the shape stays put until the pen lifts: a hand shifting as
    // it lets go must not drag a tail off the clean circle.
    if (hold.current?.snapped) return;
    if (livePoints.current) holdFrom(event.clientX, event.clientY);
    // A pen reports far more positions than the frames React draws; the
    // coalesced ones between frames make curves smooth instead of jagged.
    const events = event.nativeEvent.getCoalescedEvents?.() ?? [event.nativeEvent];
    for (const e of events.length ? events : [event.nativeEvent]) {
      const [x, y] = pointAt(e);
      if (tool === "eraser") erase(x, y);
      else if (livePoints.current) livePoints.current = addPoint(livePoints.current, x, y);
    }
    if (livePoints.current) {
      // Along the ruler only the two ends matter: the line is straight.
      if (guide.current && livePoints.current.length > 4) livePoints.current = [...livePoints.current.slice(0, 2), ...livePoints.current.slice(-2)];
      setLive(livePoints.current);
    }
  }

  function up() {
    const points = livePoints.current;
    if (points && (tool === "pen" || tool === "highlighter")) {
      onAdd({ id: newId(), kind: tool, page, colour, width: penWidth, points });
    }
    if (tool === "lasso" && !dragging.current && loop) setPicked(lassoPicks(annotations, loop));
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
    dragging.current = null;
    setLoop(null);
    livePoints.current = null;
    gesture.current = null;
    guide.current = null;
    setLive(null);
  }

  function recolour(c: InkColour) {
    onReplace(
      chosen.map((a) => ({ ...a, colour: c })),
      newId(),
    );
  }

  return (
    <div ref={layer} className={`ink-layer${catches ? " catching" : ""}`} data-tool={measure ? "measure" : tool}>
      <svg
        ref={svg}
        viewBox={`0 0 1 ${aspect}`}
        preserveAspectRatio="none"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {strokes.map((s) => (
          <path
            key={s.id}
            className={`ink ink-${s.kind}${picked.includes(s.id) ? " picked" : ""}`}
            d={strokePath(s.points)}
            stroke={pageInk(s.colour)}
            strokeWidth={s.width}
          />
        ))}
        {live && (tool === "pen" || tool === "highlighter") && (
          <path className={`ink ink-${tool}`} d={strokePath(live)} stroke={pageInk(colour)} strokeWidth={penWidth} />
        )}
        {loop && <path className="lasso-loop" d={`${strokePath(loop)}Z`} />}
        {measuredBoxes.map((b, i) => (
          <rect key={i} className="measure-box" x={b.left} y={b.top} width={b.right - b.left} height={b.bottom - b.top} />
        ))}
        {/* Dimension lines, with a short stop across each end. */}
        {gaps?.across && (
          <path
            className="measure-line"
            d={`M${gaps.across.from} ${gaps.across.at}H${gaps.across.to}M${gaps.across.from} ${gaps.across.at - 0.008}v0.016M${gaps.across.to} ${gaps.across.at - 0.008}v0.016`}
          />
        )}
        {gaps?.down && (
          <path
            className="measure-line"
            d={`M${gaps.down.at} ${gaps.down.from}V${gaps.down.to}M${gaps.down.at - 0.008} ${gaps.down.from}h0.016M${gaps.down.at - 0.008} ${gaps.down.to}h0.016`}
          />
        )}
        {box && (
          <rect
            className="lasso-box"
            x={box.left - 0.006}
            y={box.top - 0.006}
            width={box.right - box.left + 0.012}
            height={box.bottom - box.top + 0.012}
          />
        )}
      </svg>
      {gaps?.across && (
        <div className="measure-label" style={{ left: `${((gaps.across.from + gaps.across.to) / 2) * 100}%`, top: `${(gaps.across.at / aspect) * 100}%` }}>
          ↔ {cm(gaps.across.to - gaps.across.from)}
        </div>
      )}
      {gaps?.down && (
        <div className="measure-label" style={{ left: `${gaps.down.at * 100}%`, top: `${((gaps.down.from + gaps.down.to) / 2 / aspect) * 100}%` }}>
          ↕ {cm(gaps.down.to - gaps.down.from)}
        </div>
      )}
      {gaps && !gaps.across && !gaps.down && (
        <div
          className="measure-label"
          style={{ left: `${((measuredBoxes[1].left + measuredBoxes[1].right) / 2) * 100}%`, top: `${(measuredBoxes[1].bottom / aspect) * 100}%` }}
        >
          {t.workspace.measureOverlap}
        </div>
      )}
      {box && (
        <div className="lasso-bar" style={{ left: `${Math.max(0, box.left) * 100}%`, top: `${(Math.max(0, box.top) / aspect) * 100}%` }}>
          <ColourPicker onChange={recolour} />
          <button
            type="button"
            className="icon-button"
            aria-label={t.workspace.delete}
            title={t.workspace.delete}
            onClick={() => {
              onErase(picked, newId());
              setPicked([]);
            }}
          >
            <Trash2 size={16} strokeWidth={ICON_STROKE} aria-hidden />
          </button>
        </div>
      )}
      {texts.map((box) => (
        <PageTextView
          key={box.id}
          box={box}
          aspect={aspect}
          picked={picked.includes(box.id)}
          open={openText === box.id}
          canOpen={!measure && (tool === "select" || tool === "text")}
          grabbable={!measure && tool === "hand"}
          onMoveTo={(x, y, gesture) => {
            const [ax, ay] = place(x, y, [box.id]);
            onReplace([{ ...box, x: ax, y: ay }], gesture);
          }}
          onOpen={() => setOpenText(box.id)}
          onClose={() => {
            setOpenText((current) => (current === box.id ? null : current));
            // Put away with nothing in it, it was a mis-tap, not a text box.
            if (!box.text.trim()) onNoteDelete(box.id);
          }}
          onChange={(change) => onReplace([{ ...box, ...change }], `text-${box.id}`)}
          onDelete={() => {
            setOpenText(null);
            onNoteDelete(box.id);
          }}
        />
      ))}
      {tables.map((table) => (
        <PageTableView
          key={table.id}
          table={table}
          aspect={aspect}
          picked={picked.includes(table.id)}
          open={openTable === table.id}
          canOpen={!measure && (tool === "select" || tool === "table")}
          grabbable={!measure && tool === "hand"}
          nudgeStep={align ? GRID_STEP : 0.01}
          onMoveTo={(x, y, gesture) => {
            const [ax, ay] = place(x, y, [table.id]);
            onReplace([{ ...table, x: ax, y: ay }], gesture);
          }}
          onOpen={() => setOpenTable(table.id)}
          onClose={() => {
            setOpenTable((current) => (current === table.id ? null : current));
            // Put away with every cell empty, it was a mis-tap, not a table.
            if (table.rows.every((r) => r.every((c) => !c.trim()))) onNoteDelete(table.id);
          }}
          onChange={(change, gesture) => onReplace([{ ...table, ...change }], gesture)}
          onDelete={() => {
            setOpenTable(null);
            onNoteDelete(table.id);
          }}
        />
      ))}
      {graphs.map((graph) => (
        <GraphView
          key={graph.id}
          graph={graph}
          aspect={aspect}
          picked={picked.includes(graph.id)}
          open={openGraph === graph.id}
          canOpen={!measure && (tool === "select" || tool === "graph")}
          grabbable={!measure && tool === "hand"}
          onMoveTo={(x, y, gesture) => {
            const [ax, ay] = place(x, y, [graph.id]);
            onReplace([{ ...graph, x: ax, y: ay }], gesture);
          }}
          onOpen={() => setOpenGraph(graph.id)}
          onClose={() => {
            setOpenGraph((current) => (current === graph.id ? null : current));
            // Put away with no function typed, it was a mis-tap, not a graph.
            if (graphIsEmpty(graph)) onNoteDelete(graph.id);
          }}
          // One undo step per graph per stretch of typing, like a text box.
          onChange={(change) => onReplace([{ ...graph, ...change }], `graph-${graph.id}`)}
          onDelete={() => {
            setOpenGraph(null);
            onNoteDelete(graph.id);
          }}
        />
      ))}
      {molecules.map((molecule) => (
        <MoleculeView
          key={molecule.id}
          molecule={molecule}
          aspect={aspect}
          picked={picked.includes(molecule.id)}
          open={openMolecule === molecule.id}
          canOpen={!measure && (tool === "select" || tool === "molecule")}
          grabbable={!measure && tool === "hand"}
          onMoveTo={(x, y, gesture) => {
            const [ax, ay] = place(x, y, [molecule.id]);
            onReplace([{ ...molecule, x: ax, y: ay }], gesture);
          }}
          onOpen={() => setOpenMolecule(molecule.id)}
          onClose={() => {
            setOpenMolecule((current) => (current === molecule.id ? null : current));
            // Put away before any name was drawn, it was a mis-tap.
            if (moleculeIsEmpty(molecule)) onNoteDelete(molecule.id);
          }}
          onChange={(change, gesture) => onReplace([{ ...molecule, ...change }], gesture)}
          onDelete={() => {
            setOpenMolecule(null);
            onNoteDelete(molecule.id);
          }}
        />
      ))}
      {notes.map((note) => (
        <PageNoteView
          key={note.id}
          note={note}
          aspect={aspect}
          picked={picked.includes(note.id)}
          open={openNote === note.id}
          onOpen={() => setOpenNote(note.id)}
          onClose={() => {
            setOpenNote(null);
            // A note closed with nothing in it was a mis-tap, not a note.
            if (!note.text.trim()) onNoteDelete(note.id);
          }}
          onChange={(text) => onNoteChange({ ...note, text }, `note-${note.id}`)}
          onDelete={() => {
            setOpenNote(null);
            onNoteDelete(note.id);
          }}
        />
      ))}
    </div>
  );
}

function PageNoteView({
  note,
  aspect,
  picked,
  open,
  onOpen,
  onClose,
  onChange,
  onDelete,
}: {
  note: PageNote;
  aspect: number;
  picked: boolean;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onChange: (text: string) => void;
  onDelete: () => void;
}) {
  const { t } = useLanguage();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) onClose();
    };
    // On the next tick, so the tap that opened the note does not also close it.
    const id = setTimeout(() => document.addEventListener("pointerdown", outside), 0);
    return () => {
      clearTimeout(id);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open, onClose]);

  const style = {
    left: `${note.x * 100}%`,
    top: `${(note.y / aspect) * 100}%`,
    "--note": pageInk(note.colour),
  } as React.CSSProperties;

  if (!open) {
    return (
      <button type="button" data-annotation={note.id} className={`page-note${picked ? " picked" : ""}`} style={style} onClick={onOpen} title={note.text || t.workspace.tool.note}>
        <StickyNote size={16} strokeWidth={ICON_STROKE} aria-hidden />
        {note.text && <span className="page-note-text">{note.text}</span>}
        <span className="visually-hidden">{t.workspace.tool.note}</span>
      </button>
    );
  }
  return (
    <div ref={box} data-annotation={note.id} className={`page-note open${note.x > 0.6 ? " to-left" : ""}`} style={style}>
      <textarea
        autoFocus
        value={note.text}
        placeholder={t.workspace.notePlaceholder}
        aria-label={t.workspace.tool.note}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      />
      <div className="page-note-actions">
        <button type="button" className="icon-button" onClick={onDelete} aria-label={t.workspace.deleteNote} title={t.workspace.deleteNote}>
          <Trash2 size={16} strokeWidth={ICON_STROKE} aria-hidden />
        </button>
        <button type="button" className="button-quiet small-button" onClick={onClose}>
          {t.workspace.closeNote}
        </button>
      </div>
    </div>
  );
}

/**
 * Text typed straight onto the page, with maths, chemistry and units. Its
 * size is a fraction of the page width (100cqw is the page's width), so it
 * grows and shrinks with the page like the ink does.
 */
function PageTextView({
  box,
  aspect,
  picked,
  open,
  canOpen,
  grabbable,
  onMoveTo,
  onOpen,
  onClose,
  onChange,
  onDelete,
}: {
  box: PageText;
  aspect: number;
  picked: boolean;
  open: boolean;
  canOpen: boolean;
  /** With the hand tool, pressing on it picks it up and moves it. */
  grabbable: boolean;
  onMoveTo: (x: number, y: number, gesture: string) => void;
  onOpen: () => void;
  onClose: () => void;
  onChange: (change: Partial<PageText>) => void;
  onDelete: () => void;
}) {
  const { t } = useLanguage();
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!holder.current?.contains(event.target as Node)) onClose();
    };
    // On the next tick, so the tap that opened it does not also close it.
    const id = setTimeout(() => document.addEventListener("pointerdown", outside), 0);
    return () => {
      clearTimeout(id);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open, onClose]);

  const style = {
    left: `${box.x * 100}%`,
    top: `${(box.y / aspect) * 100}%`,
    maxWidth: `${Math.max(0.15, 1 - box.x) * 100}%`,
    color: pageInk(box.colour),
    fontSize: `calc(${box.size} * 100cqw)`,
  } as React.CSSProperties;
  const sizes = Object.entries(TEXT_SIZES) as [keyof typeof TEXT_SIZES, number][];

  return (
    <div
      ref={holder}
      data-annotation={box.id}
      className={`page-text${open ? " open" : ""}${picked ? " picked" : ""}${canOpen ? " can-open" : ""}${grabbable ? " grabbable" : ""}`}
      style={style}
      onPointerDown={grabbable ? (e) => dragOnPage(e, holder.current!, box, aspect, onMoveTo) : undefined}
    >
      <div className="page-text-body" onClick={() => canOpen && !open && onOpen()}>
        {box.text.trim() ? <Rich>{box.text}</Rich> : <span className="page-text-empty">…</span>}
      </div>
      {open && (
        // Always the app's own size and colours, whatever the zoom: it is a
        // tool for writing the text, not part of the page.
        // Near the right edge it opens leftwards, and in the lower part of the
        // page upwards, so it does not run off the page out of sight.
        <div className={`page-text-editor${box.x > 0.55 ? " to-left" : ""}${box.y / aspect > 0.6 ? " above" : ""}`}>
          <MathEditor
            value={box.text}
            label={t.workspace.tool.text}
            onChange={(text) => onChange({ text })}
            onKeyDown={(e) => {
              if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) onClose();
            }}
          />
          <div className="page-text-actions">
            <div className="segmented" role="group" aria-label={t.math.size}>
              {sizes.map(([name, size]) => (
                <button key={name} type="button" className={box.size === size ? "active" : ""} aria-pressed={box.size === size} onClick={() => onChange({ size })}>
                  {t.math.sizes[name]}
                </button>
              ))}
            </div>
            <ColourPicker value={box.colour} onChange={(colour) => onChange({ colour })} />
            <button type="button" className="icon-button" onClick={onDelete} aria-label={t.math.delete} title={t.math.delete}>
              <Trash2 size={16} strokeWidth={ICON_STROKE} aria-hidden />
            </button>
            <button type="button" className="button small-button" onClick={onClose}>
              {t.math.done}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * A table drawn on the page among the handwriting. Its lines and words take
 * the chosen ink colour, and its size, like a text box's, is a fraction of the
 * page width, so it grows and shrinks with the page. Open, its cells become
 * boxes to type in, with a bar of its own beneath it; closed, it is part of
 * the page, maths and all.
 */
function PageTableView({
  table,
  aspect,
  picked,
  open,
  canOpen,
  grabbable,
  nudgeStep,
  onMoveTo,
  onOpen,
  onClose,
  onChange,
  onDelete,
}: {
  table: PageTable;
  aspect: number;
  picked: boolean;
  open: boolean;
  canOpen: boolean;
  /** With the hand tool, pressing on it picks it up and moves it. */
  grabbable: boolean;
  /** How far an arrow key moves it: one grid step with auto-align on. */
  nudgeStep: number;
  onMoveTo: (x: number, y: number, gesture: string) => void;
  onOpen: () => void;
  onClose: () => void;
  onChange: (change: Partial<PageTable>, gesture: string) => void;
  onDelete: () => void;
}) {
  const { t } = useLanguage();
  const holder = useRef<HTMLDivElement>(null);
  const { rows } = table;
  // The cell the row and column buttons act on, and the one to put the caret
  // in next, after Tab or opening the table.
  const [current, setCurrent] = useState<Cell>({ row: 0, column: 0 });
  const [focus, setFocus] = useState<Cell | null>(null);
  const at = { row: Math.min(current.row, rows.length - 1), column: Math.min(current.column, rows[0].length - 1) };
  // The bar is drawn into the pane's slot under its toolbar rather than next
  // to the table. Attached to the table it moved with it: under the table,
  // every row added pushed it down; above it, it still shifted, and clicking
  // an arrow again and again meant chasing it. In the slot it never moves.
  const bar = useRef<HTMLDivElement>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    setSlot(open ? (holder.current?.closest(".doc-pane")?.querySelector<HTMLElement>(".ink-bar-slot") ?? null) : null);
  }, [open]);

  // Fixed in one place, the bar could sit right over the cells being filled
  // in, so it can be dragged by its grip. Where it was left is remembered, so
  // the next table's bar opens there too.
  const [offset, setOffset] = useState(storedBarOffset);
  function moveBar(dx: number, dy: number) {
    const el = bar.current;
    const pane = el?.closest(".doc-pane")?.getBoundingClientRect();
    if (!el || !pane) return;
    setOffset((o) => {
      // Kept inside the pane, so it can never be lost off the side of it.
      const rect = el.getBoundingClientRect();
      const x = o.x + Math.min(Math.max(dx, pane.left - rect.left), pane.right - rect.right);
      const y = o.y + Math.min(Math.max(dy, pane.top - rect.top), pane.bottom - rect.bottom);
      return { x: Math.round(x), y: Math.round(y) };
    });
  }
  function startBarDrag(event: ReactPointerEvent<HTMLElement>) {
    event.preventDefault();
    const grip = event.currentTarget;
    grip.setPointerCapture(event.pointerId);
    let last = { x: event.clientX, y: event.clientY };
    const move = (e: PointerEvent) => {
      moveBar(e.clientX - last.x, e.clientY - last.y);
      last = { x: e.clientX, y: e.clientY };
    };
    const up = () => {
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", up);
      setOffset((o) => {
        storeBarOffset(o);
        return o;
      });
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", up);
  }
  function nudgeBar(event: ReactKeyboardEvent<HTMLElement>) {
    const steps: Record<string, [number, number]> = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    moveBar(...step);
    // After this render, so it stores where the bar ended up.
    setTimeout(() => setOffset((o) => (storeBarOffset(o), o)), 0);
  }

  useEffect(() => {
    if (!open) return;
    // Opening it puts the caret in the cell last worked on.
    setFocus((f) => f ?? current);
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!holder.current?.contains(target) && !bar.current?.contains(target)) onClose();
    };
    // On the next tick, so the tap that opened it does not also close it.
    const id = setTimeout(() => document.addEventListener("pointerdown", outside), 0);
    return () => {
      clearTimeout(id);
      document.removeEventListener("pointerdown", outside);
    };
    // `current` is left out on purpose: it is read once, on opening.
  }, [open, onClose]);

  // Where the caret goes in the focused cell once React has drawn it: after a
  // symbol from the palette, inside its brackets.
  const caret = useRef<number | null>(null);
  useEffect(() => {
    if (!open || !focus) return;
    const box = holder.current?.querySelector<HTMLTextAreaElement>(`[data-cell="${focus.row}-${focus.column}"]`);
    box?.focus();
    if (box && caret.current !== null) box.setSelectionRange(caret.current, caret.current);
    caret.current = null;
    setFocus(null);
  }, [open, focus, rows]);

  // A palette key goes into the cell being written in, where its caret is.
  // The palette's keys never take focus, so the cell keeps its selection.
  function insert(snippet: Snippet) {
    const box = holder.current?.querySelector<HTMLTextAreaElement>(`[data-cell="${at.row}-${at.column}"]`);
    const text = rows[at.row][at.column];
    const start = box?.selectionStart ?? text.length;
    const end = box?.selectionEnd ?? text.length;
    const next = insertSnippet(text, start, end, snippet);
    setRows((all) => withCell(all, at, next.text.slice(0, 2000)), `table-${table.id}`);
    caret.current = Math.min(next.cursor, 2000);
    setFocus(at);
  }

  function setRows(change: (rows: string[][]) => string[][], gesture = newId()) {
    onChange({ rows: change(rows) }, gesture);
  }

  function goTo(cell: Cell) {
    setCurrent(cell);
    setFocus(cell);
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>, cell: Cell) {
    if (event.key === "Tab") {
      // Along the row and onto the next; past the last cell, a new row.
      event.preventDefault();
      const next = nextCell(rows, cell, event.shiftKey);
      if (next) goTo(next);
      else {
        setRows((r) => withRow(r, r.length));
        goTo({ row: rows.length, column: 0 });
      }
    } else if (event.key === "Escape" || (event.key === "Enter" && (event.ctrlKey || event.metaKey))) {
      onClose();
    }
  }

  // Cells copied from Excel, Sheets or a Word table spread over the cells
  // from this one on, as they do on a table board.
  function onPaste(event: ReactClipboardEvent<HTMLTextAreaElement>, cell: Cell) {
    const text = event.clipboardData.getData("text/plain");
    if (!text.includes("\t")) return;
    event.preventDefault();
    setRows((r) => pasteInto(r, cell, parseTable(text)));
  }

  // Dragging the table by its handle. Without it, moving a table meant
  // switching to the lasso and drawing round it.
  function startMove(event: ReactPointerEvent<HTMLElement>) {
    // Through onMoveTo, so auto-align applies to the handle as to the hand tool.
    dragOnPage(event, holder.current!, table, aspect, onMoveTo);
  }

  function nudge(event: ReactKeyboardEvent<HTMLElement>) {
    const s = nudgeStep;
    const steps: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    const [x, y] = keptOnPage(table.x + step[0], table.y + step[1], aspect);
    onMoveTo(x, y, `nudge-${table.id}`);
  }

  // Dragging the right-hand edge. Widths are fractions of the page, so the
  // pointer is measured against the page this table sits on.
  function startResize(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const page = holder.current!.parentElement!.getBoundingClientRect();
    const gesture = newId();
    const move = (e: PointerEvent) => {
      const width = (e.clientX - page.left) / page.width - table.x;
      onChange({ width: round(Math.min(Math.max(0.1, width), Math.max(0.1, 1 - table.x))) }, `resize-${gesture}`);
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
  }

  const style = {
    left: `${table.x * 100}%`,
    top: `${(table.y / aspect) * 100}%`,
    width: `${table.width * 100}%`,
    color: pageInk(table.colour),
    fontSize: `calc(${table.size} * 100cqw)`,
  } as React.CSSProperties;
  const points = Math.round(table.size * POINTS_PER_PAGE_WIDTH);
  const height = rows.length;
  const width = rows[0].length;

  return (
    <div
      ref={holder}
      data-annotation={table.id}
      className={`page-table${open ? " open" : ""}${picked ? " picked" : ""}${canOpen ? " can-open" : ""}${grabbable ? " grabbable" : ""}`}
      style={style}
      onPointerDown={grabbable ? (e) => dragOnPage(e, holder.current!, table, aspect, onMoveTo) : undefined}
    >
      <table onClick={() => canOpen && !open && onOpen()}>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((text, c) => (
                <td key={c} className={open && at.row === r && at.column === c ? "current" : undefined}>
                  {open ? (
                    <textarea
                      data-cell={`${r}-${c}`}
                      value={text}
                      rows={1}
                      maxLength={2000}
                      aria-label={t.workspace.cellLabel(r + 1, c + 1)}
                      onFocus={() => setCurrent({ row: r, column: c })}
                      onChange={(e) => setRows((all) => withCell(all, { row: r, column: c }, e.target.value), `table-${table.id}`)}
                      onKeyDown={(e) => onKeyDown(e, { row: r, column: c })}
                      onPaste={(e) => onPaste(e, { row: r, column: c })}
                    />
                  ) : text.trim() ? (
                    <Rich>{text}</Rich>
                  ) : null}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {open && (
        <>
          <button
            type="button"
            className="page-table-move"
            aria-label={t.workspace.moveTable}
            title={t.workspace.moveTable}
            onPointerDown={startMove}
            onKeyDown={nudge}
          >
            <Move size={14} strokeWidth={2} aria-hidden />
          </button>
          <div
            className="page-table-resize"
            role="separator"
            aria-orientation="vertical"
            aria-label={t.workspace.resizeTable}
            title={t.workspace.resizeTable}
            onPointerDown={startResize}
          />
          {/* Always the app's own size and colours, whatever the zoom: it is a
              tool for the table, not part of the page. Drawn into the slot
              under the pane's toolbar; see `slot` above. */}
          {slot &&
            createPortal(
          <div
            ref={bar}
            className="page-table-actions"
            role="toolbar"
            aria-label={t.workspace.tool.table}
            style={{ transform: `translate(calc(-50% + ${offset.x}px), ${offset.y}px)` }}
          >
            <button
              type="button"
              className="bar-grip"
              aria-label={t.workspace.moveBar}
              title={t.workspace.moveBar}
              onPointerDown={startBarDrag}
              onKeyDown={nudgeBar}
            >
              <GripVertical size={16} strokeWidth={ICON_STROKE} aria-hidden />
            </button>
            {/* Two counters rather than add/delete buttons per row and column:
                four icons that differed by a line or two read as one, and a
                number says how big the table is at a glance. */}
            <Counter
              label={t.workspace.rowsCount}
              value={height}
              max={MAX_ROWS}
              more={t.workspace.oneMoreRow}
              fewer={t.workspace.oneFewerRow}
              onChange={(n) => setRows((r) => resized(r, n, width))}
            />
            <Counter
              label={t.workspace.columnsCount}
              value={width}
              max={MAX_COLUMNS}
              more={t.workspace.oneMoreColumn}
              fewer={t.workspace.oneFewerColumn}
              onChange={(n) => setRows((r) => resized(r, height, n))}
            />
            {/* A counter in points rather than Small / Medium / Large: three
                steps were too coarse to fit a table's words to its cells. */}
            <Counter
              label={t.workspace.fontSize}
              value={points}
              min={MIN_POINTS}
              max={MAX_POINTS}
              more={t.workspace.biggerText}
              fewer={t.workspace.smallerText}
              onChange={(n) => onChange({ size: n / POINTS_PER_PAGE_WIDTH }, `size-${table.id}`)}
            />
            <ColourPicker value={table.colour} onChange={(colour) => onChange({ colour }, newId())} />
            <button type="button" className="icon-button" onClick={onDelete} aria-label={t.workspace.deleteTable} title={t.workspace.deleteTable}>
              <Trash2 size={16} strokeWidth={ICON_STROKE} aria-hidden />
            </button>
            <button type="button" className="button small-button" onClick={onClose}>
              {t.math.done}
            </button>
            {/* The text box's maths, chemistry and units keys, for the cell
                being written in, and how that cell will look: inside the
                table it shows its LaTeX until the table is closed. */}
            <div className="page-table-maths math-editor">
              <MathPalette onInsert={insert} />
              {/[$\\]/.test(rows[at.row][at.column]) && (
                <div className="math-preview" aria-label={t.math.preview}>
                  <span className="small muted">{t.math.preview}</span>
                  <Rich>{rows[at.row][at.column]}</Rich>
                </div>
              )}
            </div>
          </div>,
              slot,
            )}
        </>
      )}
    </div>
  );
}

/** A number with an arrow up and an arrow down beside it: rows, columns, text size. */
function Counter({
  label,
  value,
  min = 1,
  max,
  more,
  fewer,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  more: string;
  fewer: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="counter" role="group" aria-label={label}>
      <span className="counter-label">{label}</span>
      <span className="counter-value" aria-live="polite">
        {value}
      </span>
      <span className="counter-arrows">
        <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={more} title={more}>
          <ChevronUp size={14} strokeWidth={2} aria-hidden />
        </button>
        <button type="button" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={fewer} title={fewer}>
          <ChevronDown size={14} strokeWidth={2} aria-hidden />
        </button>
      </span>
    </div>
  );
}
