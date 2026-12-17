import { type Annotation, type InkColour, type PageNote } from "@tilearn/shared";
import {
  Eraser,
  Grid3x3,
  Hand,
  Hexagon,
  Highlighter,
  LassoSelect,
  Magnet,
  MousePointer2,
  MoveHorizontal,
  Pen,
  Plus,
  Redo2,
  Ruler as RulerIcon,
  RulerDimensionLine,
  Table,
  ChartSpline,
  StickyNote,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLanguage } from "../i18n";
import { ICON_STROKE } from "../icons";
import { WHEEL_ZOOM, clampZoom, rulerEdges, scrollAfterZoom, stepZoom, type Edge } from "./geometry";
import { GridRulers } from "./GridRulers";
import { ColourPicker } from "./ColourPicker";
import { PEN_SIZES, START_PEN_SIZES, type InkProps, type Tool } from "./InkLayer";
import { pageInk } from "./colour";
import { Ruler, RULER_THICKNESS, type RulerPlace } from "./Ruler";

// The toolbar shows the tools in this order. The eraser sits right after the
// pen and highlighter, because students switch between writing and rubbing
// out all the time; down at the end, past table and graph, it was a long
// reach for the tool they pick most after the pen.
const TOOL_ICONS: Record<Tool, LucideIcon> = {
  select: MousePointer2,
  hand: Hand,
  pen: Pen,
  highlighter: Highlighter,
  eraser: Eraser,
  note: StickyNote,
  text: Type,
  table: Table,
  graph: ChartSpline,
  molecule: Hexagon,
  lasso: LassoSelect,
};

// Each tool remembers its own colour, so going from a red pen to the
// highlighter picks up yellow again rather than highlighting in red.
// For a graph, the colour of its first curve; the axes stay black.
// For a molecule, its bonds; oxygen, nitrogen and the rest keep their own.
const START_COLOURS: Record<"pen" | "highlighter" | "note" | "text" | "table" | "graph" | "molecule", InkColour> = {
  pen: "ink",
  highlighter: "yellow",
  note: "yellow",
  text: "ink",
  table: "ink",
  graph: "blue",
  molecule: "ink",
};
const hasColour = (tool: Tool): tool is keyof typeof START_COLOURS => tool in START_COLOURS;
const hasSize = (tool: Tool): tool is keyof typeof PEN_SIZES => tool in PEN_SIZES;

// The pen and highlighter sizes last picked, like the table bar's place: the
// student's own taste rather than their work, so kept in the browser.
const PEN_SIZE_KEY = "tilearn.penSizes";
function storedPenSizes(): typeof START_PEN_SIZES {
  try {
    const value = JSON.parse(localStorage.getItem(PEN_SIZE_KEY) ?? "null");
    const ok = (n: unknown, tool: keyof typeof PEN_SIZES) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < PEN_SIZES[tool].length;
    if (ok(value?.pen, "pen") && ok(value?.highlighter, "highlighter")) return { pen: value.pen, highlighter: value.highlighter };
  } catch {
    // Unreadable or blocked: the usual sizes.
  }
  return START_PEN_SIZES;
}

// A CSS centimetre. Only for a picture, which has no printed size of its own.
const SCREEN_PX_PER_CM = 96 / 2.54;
const PAGE_GAP = 16;

// Auto-align and the grid marks are the student's way of working rather than
// part of a material, so they live in the browser and stay on for every page.
const ALIGN_KEY = "tilearn.workspace.align";
const GRID_KEY = "tilearn.workspace.gridMarks";
function storedFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === "on";
  } catch {
    // Unreadable or blocked: off, as it starts.
    return false;
  }
}
function storeFlag(key: string, on: boolean) {
  try {
    localStorage.setItem(key, on ? "on" : "off");
  } catch {
    // Not remembered, but it still works for this visit.
  }
}

export interface History {
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export interface PagesArgs {
  /** On-screen width of a page, in CSS pixels. */
  width: number;
  zoom: number;
  ink: InkProps;
  byPage: Map<number, Annotation[]>;
}

interface Props {
  label: string;
  annotations: Annotation[];
  setAnnotations: (change: (all: Annotation[]) => Annotation[], key?: string | null) => void;
  history: History;
  /**
   * Off while a text document is being edited as plain text. (Its read view
   * is a page and takes ink like any other; see DocumentPane.tsx.)
   */
  canDraw: boolean;
  /** The first page's real width, so the ruler measures true centimetres. */
  pageWidthCm?: number;
  pageCount: number;
  /** Before the undo buttons: a document's read/edit switch, a paper's ruling. */
  toolbarExtra?: ReactNode;
  /** Off where the pane around it already has undo buttons and Ctrl+Z. */
  ownHistory?: boolean;
  onAddToBoard?: (text: string) => void;
  /** Gets the selection with its line breaks, which become the table's rows. */
  onMakeTable?: (text: string) => void;
  children: (args: PagesArgs) => ReactNode;
}

/**
 * A scrolling stack of pages to read and write on: the tools, zoom, pinch,
 * dragging the view, the ruler, and sending selected text to a board. The
 * document and the paper boards both use it, so they draw the same way.
 */
export function InkSurface({
  label,
  annotations,
  setAnnotations,
  history,
  canDraw,
  pageWidthCm,
  pageCount,
  toolbarExtra,
  ownHistory = true,
  onAddToBoard,
  onMakeTable,
  children,
}: Props) {
  const { t } = useLanguage();
  const [tool, setTool] = useState<Tool>("select");
  const [colours, setColours] = useState(START_COLOURS);
  const [penSizes, setPenSizes] = useState(storedPenSizes);
  useEffect(() => {
    try {
      localStorage.setItem(PEN_SIZE_KEY, JSON.stringify(penSizes));
    } catch {
      // Not remembered, but the size holds for this visit.
    }
  }, [penSizes]);
  // A pen still picked when drawing switches off (Edit on a text document)
  // would leave no tool lit in the toolbar and a crosshair over the text box.
  if (!canDraw && tool !== "select" && tool !== "hand") setTool("select");
  const [zoom, setZoom] = useState(1);
  const scroller = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const [fitWidth, setFitWidth] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const zoomAnchor = useRef<{ x: number; y: number; from: number } | null>(null);

  // Zoom 100% is "the page fills the pane", whatever size the pane is, so
  // dragging the divider keeps the page fitting rather than cropping it.
  useEffect(() => {
    const el = scroller.current!;
    const observer = new ResizeObserver(() => {
      // Hidden while the other side takes the whole screen: keep the old
      // width, or every page would be redrawn tiny and the reading place lost.
      if (el.clientWidth === 0) return;
      setFitWidth(Math.max(200, el.clientWidth - 2 * PAGE_GAP));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const zoomTo = useCallback((next: number, anchor?: { x: number; y: number }) => {
    setZoom((current) => {
      const clamped = clampZoom(next);
      if (clamped !== current) {
        const el = scroller.current!;
        zoomAnchor.current = { ...(anchor ?? { x: el.clientWidth / 2, y: 0 }), from: current };
      }
      return clamped;
    });
  }, []);

  useLayoutEffect(() => {
    const anchor = zoomAnchor.current;
    const el = scroller.current;
    if (!anchor || !el) return;
    zoomAnchor.current = null;
    el.scrollLeft = scrollAfterZoom(el.scrollLeft, anchor.x, anchor.from, zoom);
    el.scrollTop = scrollAfterZoom(el.scrollTop, anchor.y, anchor.from, zoom);
  }, [zoom]);

  // Ctrl + wheel (and a trackpad pinch, which browsers report the same way)
  // zooms the pages rather than the whole app. Needs a non-passive listener
  // to stop the browser zooming everything.
  //
  // With the hand picked, the plain wheel zooms too: the hand already moves
  // the page by dragging, so the wheel is free to do the other half, as in a
  // map. Read through a ref so the listener is not re-added on every tool pick.
  const toolNow = useRef(tool);
  toolNow.current = tool;
  useEffect(() => {
    const el = scroller.current!;
    const onWheel = (event: WheelEvent) => {
      // The ruler turns on the wheel and has already claimed this one.
      if (event.defaultPrevented) return;
      if (!event.ctrlKey && !event.metaKey && toolNow.current !== "hand") return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      setZoom((current) => {
        const next = clampZoom(current * Math.exp(-event.deltaY * WHEEL_ZOOM));
        if (next !== current) zoomAnchor.current = { x: event.clientX - rect.left, y: event.clientY - rect.top, from: current };
        return next;
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // ---- Dragging the view, and pinching --------------------------------------

  // Two-finger pinch on a touch screen. One finger still scrolls, or draws
  // when a drawing tool is picked.
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  // The hand tool, or the middle mouse button with any tool: the page follows
  // the pointer, the way it does in a PDF reader.
  const pan = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  function pointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch") {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.current.size === 2) {
        const [a, b] = [...touches.current.values()];
        pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom };
      }
      // A finger scrolls natively; only the mouse and pen need dragging by hand.
      return;
    }
    const middle = event.button === 1;
    if (!middle && !(tool === "hand" && event.button === 0)) return;
    if ((event.target as HTMLElement).closest("button, textarea, input, .page-note, .page-text.open, .ruler")) return;
    event.preventDefault();
    const el = scroller.current!;
    el.setPointerCapture(event.pointerId);
    pan.current = { x: event.clientX, y: event.clientY, left: el.scrollLeft, top: el.scrollTop };
    el.classList.add("panning");
  }

  function pointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (pan.current) {
      const el = scroller.current!;
      el.scrollLeft = pan.current.left - (event.clientX - pan.current.x);
      el.scrollTop = pan.current.top - (event.clientY - pan.current.y);
      return;
    }
    if (!touches.current.has(event.pointerId)) return;
    touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!pinch.current || touches.current.size !== 2) return;
    const [a, b] = [...touches.current.values()];
    const rect = scroller.current!.getBoundingClientRect();
    zoomTo(pinch.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.distance), {
      x: (a.x + b.x) / 2 - rect.left,
      y: (a.y + b.y) / 2 - rect.top,
    });
  }

  function pointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (pan.current) {
      pan.current = null;
      scroller.current!.classList.remove("panning");
    }
    touches.current.delete(event.pointerId);
    if (touches.current.size < 2) pinch.current = null;
  }

  // Which page is on screen, for "Page 3 of 12".
  function onScroll() {
    const el = scroller.current!;
    const line = el.scrollTop + el.clientHeight / 3;
    let current = 1;
    for (const page of el.querySelectorAll<HTMLElement>(".doc-page")) {
      if (page.offsetTop <= line) current = Number(page.dataset.page) + 1;
    }
    setPageNumber(current);
  }

  // ---- The ruler ------------------------------------------------------------

  const [ruler, setRuler] = useState<RulerPlace | null>(null);
  const rulerRef = useRef(ruler);
  rulerRef.current = ruler;

  function toggleRuler() {
    if (ruler) {
      setRuler(null);
      return;
    }
    const el = view.current!;
    // Out across the middle of what is on screen, lying flat.
    setRuler({ x: el.clientWidth / 2, y: el.clientHeight / 2, angle: 0 });
  }

  // Read at the moment a pen touches down, so it is where the ruler is now.
  const edgesNow = useCallback((): Edge[] | null => {
    const place = rulerRef.current;
    if (!place || !view.current) return null;
    const rect = view.current.getBoundingClientRect();
    return rulerEdges(rect.left + place.x, rect.top + place.y, place.angle, RULER_THICKNESS);
  }, []);

  // ---- Auto-align and the grid marks ------------------------------------------

  const [align, setAlign] = useState(() => storedFlag(ALIGN_KEY));
  const [gridMarks, setGridMarks] = useState(() => storedFlag(GRID_KEY));

  function toggleAlign() {
    setAlign(!align);
    storeFlag(ALIGN_KEY, !align);
  }

  function toggleGridMarks() {
    setGridMarks(!gridMarks);
    storeFlag(GRID_KEY, !gridMarks);
  }

  // ---- Measuring between two things -----------------------------------------

  // A mode on top of the tools rather than one of them: it is switched on from
  // the corner with the grid, and picking a tool from the toolbar ends it.
  const [measuring, setMeasuring] = useState(false);
  const [measured, setMeasured] = useState<string[]>([]);
  // Read when a pick lands, so the ink props need not change with every mark.
  const annotationsNow = useRef(annotations);
  annotationsNow.current = annotations;
  // Page widths in real centimetres, as the ruler measures them. A picture
  // has no printed size, so it gets screen centimetres at 100%, as the ruler does.
  const cmPerPage = pageWidthCm ?? fitWidth / SCREEN_PX_PER_CM;

  function toggleMeasuring() {
    setMeasuring(!measuring);
    setMeasured([]);
  }

  function pickTool(name: Tool) {
    setTool(name);
    setMeasuring(false);
    setMeasured([]);
  }

  const pickToMeasure = useCallback((id: string | null) => {
    setMeasured((current) => {
      if (!id) return [];
      if (current.includes(id)) return current.filter((c) => c !== id);
      // A third pick starts again from it. So does a second on another page:
      // the gap between two pages is not a distance on paper.
      const all = annotationsNow.current;
      const first = all.find((a) => a.id === current[0]);
      const next = all.find((a) => a.id === id);
      if (current.length >= 2 || !first || first.page !== next?.page) return [id];
      return [...current, id];
    });
  }, []);

  useEffect(() => {
    if (!measuring) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMeasuring(false);
        setMeasured([]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [measuring]);

  // ---- Marks ----------------------------------------------------------------

  const ink: InkProps = useMemo(
    () => ({
      tool,
      align,
      measure: measuring ? { ids: measured, cmPerPage, onPick: pickToMeasure } : null,
      colour: hasColour(tool) ? colours[tool] : "ink",
      penWidth: hasSize(tool) ? PEN_SIZES[tool][penSizes[tool]] : PEN_SIZES.pen[START_PEN_SIZES.pen],
      onAdd: (annotation) => setAnnotations((all) => [...all, annotation], `note-${annotation.id}`),
      onErase: (ids, gesture) => setAnnotations((all) => all.filter((a) => !ids.includes(a.id)), `erase-${gesture}`),
      onReplace: (changed, gesture) => {
        const byId = new Map(changed.map((a) => [a.id, a]));
        setAnnotations((all) => all.map((a) => byId.get(a.id) ?? a), `change-${gesture}`);
      },
      onNoteChange: (note: PageNote, gesture) => setAnnotations((all) => all.map((a) => (a.id === note.id ? note : a)), gesture),
      onNoteDelete: (id) => setAnnotations((all) => all.filter((a) => a.id !== id), `note-${id}`),
      onNotePlaced: () => setTool("select"),
      rulerEdges: edgesNow,
    }),
    [tool, align, measuring, measured, cmPerPage, pickToMeasure, colours, penSizes, setAnnotations, edgesNow],
  );

  const byPage = useMemo(() => {
    const pages = new Map<number, Annotation[]>();
    for (const a of annotations) pages.set(a.page, [...(pages.get(a.page) ?? []), a]);
    return pages;
  }, [annotations]);

  // ---- Selecting text to send to a board ------------------------------------

  const pane = useRef<HTMLDivElement>(null);
  // `text` is folded onto one line for a card or a branch; `raw` keeps the
  // line breaks, because a table needs them to know where its rows are.
  const [picked, setPicked] = useState<{ text: string; raw: string; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!onAddToBoard) return;
    const onChange = () => {
      const selection = document.getSelection();
      const raw = selection?.toString() ?? "";
      const text = raw.replace(/\s+/g, " ").trim();
      if (!selection || !text || selection.rangeCount === 0 || !scroller.current?.contains(selection.anchorNode)) {
        setPicked(null);
        return;
      }
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      const box = pane.current!.getBoundingClientRect();
      setPicked({ text, raw, x: rect.left + rect.width / 2 - box.left, y: rect.top - box.top });
    };
    document.addEventListener("selectionchange", onChange);
    return () => document.removeEventListener("selectionchange", onChange);
  }, [onAddToBoard]);

  function sendPicked() {
    if (!picked || !onAddToBoard) return;
    onAddToBoard(picked.text);
    document.getSelection()?.removeAllRanges();
    setPicked(null);
  }

  function tablePicked() {
    if (!picked || !onMakeTable) return;
    onMakeTable(picked.raw);
    document.getSelection()?.removeAllRanges();
    setPicked(null);
  }

  // ---- Keyboard -------------------------------------------------------------

  // Ctrl+Z undoes on whichever side the pointer is over. Inside a text box the
  // browser's own undo for that box wins.
  const hovered = useRef(false);
  const { undo, redo } = history;
  useEffect(() => {
    if (!ownHistory) return;
    const onKey = (event: KeyboardEvent) => {
      if (!hovered.current || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      if ((event.target as HTMLElement).closest("textarea, input, [contenteditable]")) return;
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ownHistory, undo, redo]);

  const pageWidth = Math.round(fitWidth * zoom);
  const pxPerCm = pageWidthCm ? pageWidth / pageWidthCm : SCREEN_PX_PER_CM * zoom;
  const tools = (Object.keys(TOOL_ICONS) as Tool[]).filter((name) => canDraw || name === "select" || name === "hand");

  return (
    <section
      ref={pane}
      className="doc-pane"
      aria-label={label}
      onPointerEnter={() => (hovered.current = true)}
      onPointerLeave={() => (hovered.current = false)}
    >
      <div className="pane-toolbar" role="toolbar" aria-label={t.workspace.tools}>
        <div className="tool-group">
          {tools.map((name) => {
            const Icon = TOOL_ICONS[name];
            return (
              <button
                key={name}
                type="button"
                className={`icon-button${tool === name ? " active" : ""}`}
                aria-pressed={tool === name}
                aria-label={t.workspace.tool[name]}
                title={t.workspace.tool[name]}
                onClick={() => pickTool(name)}
              >
                <Icon size={18} strokeWidth={ICON_STROKE} aria-hidden />
              </button>
            );
          })}
          {canDraw && (
            <button
              type="button"
              className={`icon-button${ruler ? " active" : ""}`}
              aria-pressed={!!ruler}
              aria-label={t.workspace.ruler}
              title={t.workspace.ruler}
              onClick={toggleRuler}
            >
              <RulerIcon size={18} strokeWidth={ICON_STROKE} aria-hidden />
            </button>
          )}
        </div>
        {canDraw && hasColour(tool) && (
          <div className="tool-group">
            <ColourPicker value={colours[tool]} onChange={(c) => setColours((current) => ({ ...current, [tool]: c }))} />
            {hasSize(tool) && (
              <label className="pen-size" title={t.workspace.penSize}>
                {/* The line at its real size on the page now, so the stops mean something at any zoom. */}
                <span className="pen-size-preview" aria-hidden>
                  <span
                    className={tool === "highlighter" ? "is-highlighter" : undefined}
                    style={{
                      width: Math.min(26, Math.max(2, PEN_SIZES[tool][penSizes[tool]] * pageWidth)),
                      height: Math.min(26, Math.max(2, PEN_SIZES[tool][penSizes[tool]] * pageWidth)),
                      background: pageInk(colours[tool]),
                    }}
                  />
                </span>
                <input
                  type="range"
                  min={0}
                  max={PEN_SIZES[tool].length - 1}
                  step={1}
                  value={penSizes[tool]}
                  aria-label={t.workspace.penSize}
                  aria-valuetext={t.workspace.penSizeOf(penSizes[tool] + 1, PEN_SIZES[tool].length)}
                  onChange={(e) => setPenSizes((current) => ({ ...current, [tool]: Number(e.target.value) }))}
                />
              </label>
            )}
          </div>
        )}
        {toolbarExtra}
        {ownHistory && (
          <div className="tool-group">
            <button type="button" className="icon-button" onClick={history.undo} disabled={!history.canUndo} aria-label={t.workspace.undo} title={t.workspace.undo}>
              <Undo2 size={18} strokeWidth={ICON_STROKE} aria-hidden />
            </button>
            <button type="button" className="icon-button" onClick={history.redo} disabled={!history.canRedo} aria-label={t.workspace.redo} title={t.workspace.redo}>
              <Redo2 size={18} strokeWidth={ICON_STROKE} aria-hidden />
            </button>
          </div>
        )}
        <div className="tool-group">
          <button type="button" className="icon-button" onClick={() => zoomTo(stepZoom(zoom, -1))} aria-label={t.workspace.zoomOut} title={t.workspace.zoomOut}>
            <ZoomOut size={18} strokeWidth={ICON_STROKE} aria-hidden />
          </button>
          <button type="button" className="zoom-level" onClick={() => zoomTo(1)} title={t.workspace.fitWidth}>
            {Math.round(zoom * 100)}%
          </button>
          <button type="button" className="icon-button" onClick={() => zoomTo(stepZoom(zoom, 1))} aria-label={t.workspace.zoomIn} title={t.workspace.zoomIn}>
            <ZoomIn size={18} strokeWidth={ICON_STROKE} aria-hidden />
          </button>
          <button type="button" className="icon-button" onClick={() => zoomTo(1)} aria-label={t.workspace.fitWidth} title={t.workspace.fitWidth}>
            <MoveHorizontal size={18} strokeWidth={ICON_STROKE} aria-hidden />
          </button>
        </div>
        {pageCount > 1 && <span className="muted small page-count">{t.workspace.pageOf(pageNumber, pageCount)}</span>}
      </div>
      {/* Where an open table's bar goes (InkLayer.tsx): just under the
          toolbar, outside the scrolling pages, so it stays in one place
          however the table grows or the pages scroll. Zero height, so it
          moves nothing when empty. */}
      <div className="ink-bar-slot" />

      <div ref={view} className="surface-view">
        <div
          ref={scroller}
          className={`doc-scroller tool-${tool}${tool !== "select" && tool !== "hand" ? " drawing" : ""}`}
          onScroll={onScroll}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={pointerUp}
          // The middle button would otherwise start the browser's own autoscroll.
          onMouseDown={(e) => {
            if (e.button === 1) e.preventDefault();
          }}
        >
          {fitWidth > 0 && children({ width: pageWidth, zoom, ink, byPage })}
        </div>
        {canDraw && gridMarks && <GridRulers view={view} scroller={scroller} zoom={zoom} pxPerCm={pxPerCm} />}
        {measuring && (
          <div className="measure-hint" role="status">
            {t.workspace.measureHint(measured.length)}
          </div>
        )}
        {ruler && <Ruler place={ruler} onMove={setRuler} pxPerCm={pxPerCm} />}
        {/* Settings for the page rather than tools to pick, so they sit in
            the corner of the pages instead of crowding the toolbar, which
            already wraps onto a second line in a narrow pane. */}
        {canDraw && (
          <div className="layout-toggles" role="group" aria-label={t.workspace.lineUp}>
            <button
              type="button"
              className={`icon-button${align ? " active" : ""}`}
              aria-pressed={align}
              aria-label={t.workspace.autoAlign}
              title={t.workspace.autoAlign}
              onClick={toggleAlign}
            >
              <Magnet size={18} strokeWidth={ICON_STROKE} aria-hidden />
            </button>
            <button
              type="button"
              className={`icon-button${gridMarks ? " active" : ""}`}
              aria-pressed={gridMarks}
              aria-label={t.workspace.gridMarks}
              title={t.workspace.gridMarks}
              onClick={toggleGridMarks}
            >
              <Grid3x3 size={18} strokeWidth={ICON_STROKE} aria-hidden />
            </button>
            <button
              type="button"
              className={`icon-button${measuring ? " active" : ""}`}
              aria-pressed={measuring}
              aria-label={t.workspace.measure}
              title={t.workspace.measure}
              onClick={toggleMeasuring}
            >
              <RulerDimensionLine size={18} strokeWidth={ICON_STROKE} aria-hidden />
            </button>
          </div>
        )}
      </div>

      {picked && (
        <div className="add-to-board" style={{ left: picked.x, top: Math.max(56, picked.y) }}>
          {/* preventDefault on pointerdown: before the click lands, the
              selection would already be gone. */}
          <button type="button" className="button" onPointerDown={(e) => e.preventDefault()} onClick={sendPicked}>
            <Plus size={16} strokeWidth={2} aria-hidden />
            {t.workspace.addToBoard}
          </button>
          {onMakeTable && (
            <button type="button" className="button" onPointerDown={(e) => e.preventDefault()} onClick={tablePicked}>
              <Table size={16} strokeWidth={2} aria-hidden />
              {t.workspace.asTable}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
