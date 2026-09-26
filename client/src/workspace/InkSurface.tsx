import { INK_COLOURS, type Annotation, type InkColour, type PageNote } from "@tilearn/shared";
import {
  Eraser,
  Hand,
  Highlighter,
  LassoSelect,
  MousePointer2,
  MoveHorizontal,
  Pen,
  Plus,
  Redo2,
  Ruler as RulerIcon,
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
import { PAGE_INK, type InkProps, type Tool } from "./InkLayer";
import { Ruler, RULER_THICKNESS, type RulerPlace } from "./Ruler";

const TOOL_ICONS: Record<Tool, LucideIcon> = {
  select: MousePointer2,
  hand: Hand,
  pen: Pen,
  highlighter: Highlighter,
  note: StickyNote,
  text: Type,
  eraser: Eraser,
  lasso: LassoSelect,
};

// Each tool remembers its own colour, so going from a red pen to the
// highlighter picks up yellow again rather than highlighting in red.
const START_COLOURS: Record<"pen" | "highlighter" | "note" | "text", InkColour> = { pen: "ink", highlighter: "yellow", note: "yellow", text: "ink" };
const hasColour = (tool: Tool): tool is keyof typeof START_COLOURS => tool in START_COLOURS;

// A CSS centimetre. Only for a picture, which has no printed size of its own.
const SCREEN_PX_PER_CM = 96 / 2.54;
const PAGE_GAP = 16;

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
  /** Off for a text document, which reflows and so cannot hold ink. */
  canDraw: boolean;
  /** The first page's real width, so the ruler measures true centimetres. */
  pageWidthCm?: number;
  pageCount: number;
  /** Before the undo buttons: a document's read/edit switch, a paper's ruling. */
  toolbarExtra?: ReactNode;
  /** Off where the pane around it already has undo buttons and Ctrl+Z. */
  ownHistory?: boolean;
  onAddToBoard?: (text: string) => void;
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
  children,
}: Props) {
  const { t } = useLanguage();
  const [tool, setTool] = useState<Tool>("select");
  const [colours, setColours] = useState(START_COLOURS);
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
  useEffect(() => {
    const el = scroller.current!;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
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

  // ---- Marks ----------------------------------------------------------------

  const ink: InkProps = useMemo(
    () => ({
      tool,
      colour: hasColour(tool) ? colours[tool] : "ink",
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
    [tool, colours, setAnnotations, edgesNow],
  );

  const byPage = useMemo(() => {
    const pages = new Map<number, Annotation[]>();
    for (const a of annotations) pages.set(a.page, [...(pages.get(a.page) ?? []), a]);
    return pages;
  }, [annotations]);

  // ---- Selecting text to send to a board ------------------------------------

  const pane = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<{ text: string; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!onAddToBoard) return;
    const onChange = () => {
      const selection = document.getSelection();
      const text = selection?.toString().replace(/\s+/g, " ").trim() ?? "";
      if (!selection || !text || selection.rangeCount === 0 || !scroller.current?.contains(selection.anchorNode)) {
        setPicked(null);
        return;
      }
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      const box = pane.current!.getBoundingClientRect();
      setPicked({ text, x: rect.left + rect.width / 2 - box.left, y: rect.top - box.top });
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
                onClick={() => setTool(name)}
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
          <div className="tool-group swatches" role="radiogroup" aria-label={t.workspace.colour}>
            {INK_COLOURS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={colours[tool] === c}
                className={`swatch${colours[tool] === c ? " active" : ""}`}
                style={{ "--swatch": PAGE_INK[c] } as React.CSSProperties}
                aria-label={t.workspace.colours[c]}
                title={t.workspace.colours[c]}
                onClick={() => setColours((current) => ({ ...current, [tool]: c }))}
              />
            ))}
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
        {ruler && <Ruler place={ruler} onMove={setRuler} pxPerCm={pxPerCm} />}
      </div>

      {picked && (
        <button
          type="button"
          className="button add-to-board"
          style={{ left: picked.x, top: Math.max(56, picked.y) }}
          // Before the click lands, the selection would already be gone.
          onPointerDown={(e) => e.preventDefault()}
          onClick={sendPicked}
        >
          <Plus size={16} strokeWidth={2} aria-hidden />
          {t.workspace.addToBoard}
        </button>
      )}
    </section>
  );
}
