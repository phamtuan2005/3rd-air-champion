import { INK_COLOURS, isStroke, type Annotation, type InkColour, type PageNote, type PageText } from "@tilearn/shared";
import { StickyNote, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useLanguage } from "../i18n";
import { Rich } from "../components/Rich";
import { ICON_STROKE } from "../icons";
import {
  addPoint,
  boundsOf,
  edgeNear,
  lassoPicks,
  moved,
  newId,
  projectOnto,
  round,
  strokePath,
  touchesStroke,
  type Edge,
} from "./geometry";
import { MathEditor } from "./MathEditor";

export type Tool = "select" | "hand" | "pen" | "highlighter" | "note" | "text" | "eraser" | "lasso";

// Text sizes as fractions of the page width. On A4, medium comes out at about
// the size of printed body text.
export const TEXT_SIZES = { small: 0.016, medium: 0.022, large: 0.032 } as const;

// Pages are always drawn white, even in dark mode (a PDF has its own colours),
// so ink on them keeps its light-mode colours rather than following the theme.
export const PAGE_INK: Record<InkColour, string> = {
  ink: "#1d1d1b",
  red: "#d93025",
  blue: "#1a56db",
  green: "#188038",
  yellow: "#f5c400",
  purple: "#8e44ad",
};

// As fractions of the page width: a fine pen line and a highlighter about as
// tall as a line of body text on an A4 page.
const WIDTHS = { pen: 0.0025, highlighter: 0.02 } as const;
const ERASER_RADIUS = 0.012;
// How close to the ruler, in screen pixels, a pen has to touch down to follow it.
const RULER_REACH = 28;

export interface InkProps {
  tool: Tool;
  colour: InkColour;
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
  colour,
  onAdd,
  onErase,
  onReplace,
  onNoteChange,
  onNoteDelete,
  onNotePlaced,
  rulerEdges,
}: Props) {
  const { t } = useLanguage();
  const svg = useRef<SVGSVGElement>(null);
  const [live, setLive] = useState<number[] | null>(null);
  const livePoints = useRef<number[] | null>(null);
  const gesture = useRef<string | null>(null);
  // The ruler edge this stroke is following, fixed when the pen touches down.
  const guide = useRef<Edge | null>(null);
  const [openNote, setOpenNote] = useState<string | null>(null);
  const [openText, setOpenText] = useState<string | null>(null);

  // The lasso: the loop being drawn, what it caught, and a move in progress.
  const [loop, setLoop] = useState<number[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const dragging = useRef<{ x: number; y: number; originals: Annotation[] } | null>(null);

  const strokes = annotations.filter(isStroke);
  const notes = annotations.filter((a): a is PageNote => a.kind === "note");
  const texts = annotations.filter((a): a is PageText => a.kind === "text");
  const chosen = annotations.filter((a) => picked.includes(a.id));
  const box = boundsOf(chosen);
  // In select and hand mode the layer lets clicks through, so the text
  // underneath can be selected, or the page dragged.
  const catches = tool !== "select" && tool !== "hand";

  // A selection belongs to the lasso: picking another tool lets it go.
  useEffect(() => {
    if (tool !== "lasso") setPicked([]);
  }, [tool]);

  // Delete or Backspace removes what the lasso caught.
  useEffect(() => {
    if (picked.length === 0) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest("textarea, input")) return;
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

  function erase(x: number, y: number) {
    const hit = strokes.filter((s) => touchesStroke(s, x, y, ERASER_RADIUS)).map((s) => s.id);
    if (hit.length) onErase(hit, gesture.current!);
  }

  function down(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || !catches) return;
    event.preventDefault();
    const [x, y] = toPage(event.clientX, event.clientY);
    if (tool === "text") {
      // With a text box open, a tap on the page puts it away rather than
      // starting another one straight underneath.
      if (openText) {
        setOpenText(null);
        return;
      }
      const box: PageText = { id: newId(), kind: "text", page, colour, x: round(x), y: round(y), size: TEXT_SIZES.medium, text: "" };
      onAdd(box);
      setOpenText(box.id);
      return;
    }
    if (tool === "note") {
      const note: PageNote = { id: newId(), kind: "note", page, colour: colour, x: round(x), y: round(y), text: "" };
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
        dragging.current = { x, y, originals: chosen };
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
  }

  function move(event: ReactPointerEvent<SVGSVGElement>) {
    if (!gesture.current) return;
    if (tool === "lasso") {
      const [x, y] = toPage(event.clientX, event.clientY);
      const drag = dragging.current;
      if (drag) onReplace(drag.originals.map((a) => moved(a, x - drag.x, y - drag.y)), gesture.current);
      else setLoop((current) => current && addPoint(current, x, y, 0.004));
      return;
    }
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
      onAdd({ id: newId(), kind: tool, page, colour, width: WIDTHS[tool], points });
    }
    if (tool === "lasso" && !dragging.current && loop) setPicked(lassoPicks(annotations, loop));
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
    <div className={`ink-layer${catches ? " catching" : ""}`} data-tool={tool}>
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
            stroke={PAGE_INK[s.colour]}
            strokeWidth={s.width}
          />
        ))}
        {live && (tool === "pen" || tool === "highlighter") && (
          <path className={`ink ink-${tool}`} d={strokePath(live)} stroke={PAGE_INK[colour]} strokeWidth={WIDTHS[tool]} />
        )}
        {loop && <path className="lasso-loop" d={`${strokePath(loop)}Z`} />}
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
      {box && (
        <div className="lasso-bar" style={{ left: `${Math.max(0, box.left) * 100}%`, top: `${(Math.max(0, box.top) / aspect) * 100}%` }}>
          {INK_COLOURS.map((c) => (
            <button
              key={c}
              type="button"
              className="swatch"
              style={{ "--swatch": PAGE_INK[c] } as React.CSSProperties}
              aria-label={t.workspace.colours[c]}
              title={t.workspace.colours[c]}
              onClick={() => recolour(c)}
            />
          ))}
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
          canOpen={tool === "select" || tool === "text"}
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
    "--note": PAGE_INK[note.colour],
  } as React.CSSProperties;

  if (!open) {
    return (
      <button type="button" className={`page-note${picked ? " picked" : ""}`} style={style} onClick={onOpen} title={note.text || t.workspace.tool.note}>
        <StickyNote size={16} strokeWidth={ICON_STROKE} aria-hidden />
        {note.text && <span className="page-note-text">{note.text}</span>}
        <span className="visually-hidden">{t.workspace.tool.note}</span>
      </button>
    );
  }
  return (
    <div ref={box} className={`page-note open${note.x > 0.6 ? " to-left" : ""}`} style={style}>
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
    color: PAGE_INK[box.colour],
    fontSize: `calc(${box.size} * 100cqw)`,
  } as React.CSSProperties;
  const sizes = Object.entries(TEXT_SIZES) as [keyof typeof TEXT_SIZES, number][];

  return (
    <div ref={holder} className={`page-text${open ? " open" : ""}${picked ? " picked" : ""}${canOpen ? " can-open" : ""}`} style={style}>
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
            <div className="swatches" role="radiogroup" aria-label={t.workspace.colour}>
              {INK_COLOURS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={box.colour === c}
                  className={`swatch${box.colour === c ? " active" : ""}`}
                  style={{ "--swatch": PAGE_INK[c] } as React.CSSProperties}
                  aria-label={t.workspace.colours[c]}
                  title={t.workspace.colours[c]}
                  onClick={() => onChange({ colour: c })}
                />
              ))}
            </div>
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
