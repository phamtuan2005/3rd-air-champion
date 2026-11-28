import { GRAPH_FUNCTIONS, type InkColour, type PageGraph } from "@tilearn/shared";
import { Plus, Trash2, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useLanguage } from "../i18n";
import { ICON_STROKE } from "../icons";
import { ColourPicker } from "./ColourPicker";
import { pageInk } from "./colour";
import { dragOnPage } from "./InkLayer";
import { readFunction, type ReadResult } from "./mathFunction";
import { autoRange, pieces, sample, tickLabel, ticks, type Range } from "./plot";

// Drawn in a box 1000 units wide, whatever its size on the page, so line
// widths and numbers grow and shrink with the page like everything else on it.
const VB = 1000;
const MARGIN = { left: 78, right: 24, top: 24, bottom: 54 };
const FONT = 28;

// Small, medium and large, as fractions of the page width. Graphs come out a
// little wider than tall, like the squared-paper graphs students draw by hand.
export const GRAPH_SIZES = { small: 0.35, medium: 0.5, large: 0.7 } as const;
const GRAPH_ASPECT = 0.7;

export function newGraph(id: string, page: number, x: number, y: number, colour: InkColour): PageGraph {
  // Never starting off the right of the page.
  const width = Math.max(0.2, Math.min(GRAPH_SIZES.medium, 0.97 - x));
  return {
    id, kind: "graph", page, colour: "ink", x, y,
    width, height: Math.round(width * GRAPH_ASPECT * 10_000) / 10_000,
    functions: [{ expression: "", colour }],
    xMin: -5, xMax: 5, yMin: null, yMax: null, grid: true,
  };
}

/** Whether there is anything to keep: a graph put away with no function typed was a mis-tap. */
export const graphIsEmpty = (graph: PageGraph) => graph.functions.every((f) => !f.expression.trim());

interface Props {
  graph: PageGraph;
  aspect: number;
  picked: boolean;
  open: boolean;
  canOpen: boolean;
  grabbable: boolean;
  onMoveTo: (x: number, y: number, gesture: string) => void;
  onOpen: () => void;
  onClose: () => void;
  onChange: (change: Partial<PageGraph>) => void;
  onDelete: () => void;
}

/**
 * A graph on the page, drawn from the functions the student typed. Closed it
 * is part of the page; open, a bar beneath it takes the functions, the ranges,
 * the grid and the size. It redraws as they type.
 */
export function GraphView({ graph, aspect, picked, open, canOpen, grabbable, onMoveTo, onOpen, onClose, onChange, onDelete }: Props) {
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

  const read = useMemo(() => graph.functions.map((f) => readFunction(f.expression)), [graph.functions]);

  return (
    <div
      ref={holder}
      data-annotation={graph.id}
      className={`page-graph${open ? " open" : ""}${picked ? " picked" : ""}${canOpen ? " can-open" : ""}${grabbable ? " grabbable" : ""}`}
      style={{ left: `${graph.x * 100}%`, top: `${(graph.y / aspect) * 100}%`, width: `${graph.width * 100}%` }}
      onPointerDown={grabbable ? (e) => dragOnPage(e, holder.current!, graph, aspect, onMoveTo) : undefined}
    >
      <div className="page-graph-body" onClick={() => canOpen && !open && onOpen()}>
        <GraphPicture graph={graph} read={read} />
      </div>
      {open && (
        <GraphEditor
          graph={graph}
          read={read}
          aspect={aspect}
          onChange={onChange}
          onClose={onClose}
          onDelete={onDelete}
          label={t.workspace.tool.graph}
        />
      )}
    </div>
  );
}

function GraphPicture({ graph, read }: { graph: PageGraph; read: ReadResult[] }) {
  const { t } = useLanguage();
  const clip = useId();
  const height = VB * (graph.height / graph.width);
  const plot = { left: MARGIN.left, top: MARGIN.top, right: VB - MARGIN.right, bottom: height - MARGIN.bottom };

  const x: Range = { min: graph.xMin, max: graph.xMax };
  const xOk = x.max > x.min;
  // Kept between renders: the page re-renders on every pointer move while the
  // student draws, and sampling each curve 400 times again each time, for a
  // graph that has not changed, made drawing beside one stutter.
  const { sampled, y, drawn } = useMemo(() => {
    const range: Range = { min: graph.xMin, max: graph.xMax };
    const ok = range.max > range.min;
    const sampled = read.map((r) => (r.ok && ok ? sample(r.fn, range) : []));
    const y: Range =
      graph.yMin !== null && graph.yMax !== null && graph.yMax > graph.yMin ? { min: graph.yMin, max: graph.yMax } : autoRange(sampled);
    return { sampled, y, drawn: sampled.map((points) => pieces(points, y)) };
  }, [read, graph.xMin, graph.xMax, graph.yMin, graph.yMax]);

  const px = (v: number) => plot.left + ((v - x.min) / (x.max - x.min)) * (plot.right - plot.left);
  const py = (v: number) => plot.bottom - ((v - y.min) / (y.max - y.min)) * (plot.bottom - plot.top);
  // The axes cross at 0 when 0 is on the graph; otherwise they run along its edge.
  const axisY = y.min <= 0 && y.max >= 0 ? py(0) : plot.bottom;
  const axisX = x.min <= 0 && x.max >= 0 ? px(0) : plot.left;
  const ink = pageInk(graph.colour);
  const xTicks = xOk ? ticks(x) : [];
  const yTicks = ticks(y);
  const shown = graph.functions.map((f, i) => ({ ...f, read: read[i], points: sampled[i], pieces: drawn[i] })).filter((f) => f.expression.trim());

  return (
    <svg viewBox={`0 0 ${VB} ${height}`} className="page-graph-svg" role="img" aria-label={shown.map((f) => f.expression).join("; ") || t.workspace.tool.graph}>
      <defs>
        <clipPath id={clip}>
          <rect x={plot.left} y={plot.top} width={plot.right - plot.left} height={plot.bottom - plot.top} />
        </clipPath>
      </defs>
      {graph.grid && (
        <g className="graph-grid">
          {xTicks.map((v) => <line key={`gx${v}`} x1={px(v)} x2={px(v)} y1={plot.top} y2={plot.bottom} />)}
          {yTicks.map((v) => <line key={`gy${v}`} x1={plot.left} x2={plot.right} y1={py(v)} y2={py(v)} />)}
        </g>
      )}
      <g stroke={ink} strokeWidth={2.5}>
        <line x1={plot.left} x2={plot.right} y1={axisY} y2={axisY} />
        <line x1={axisX} x2={axisX} y1={plot.top} y2={plot.bottom} />
        {xTicks.map((v) => <line key={`tx${v}`} x1={px(v)} x2={px(v)} y1={axisY - 7} y2={axisY + 7} />)}
        {yTicks.map((v) => <line key={`ty${v}`} x1={axisX - 7} x2={axisX + 7} y1={py(v)} y2={py(v)} />)}
      </g>
      <g fill={ink} fontSize={FONT} className="graph-numbers">
        {/* 0 is left off both axes: where they cross says it already. */}
        {xTicks.filter((v) => v !== 0 || axisX === plot.left).map((v) => (
          <text key={`lx${v}`} x={px(v)} y={Math.min(axisY + 8 + FONT, height - 8)} textAnchor="middle">{tickLabel(v)}</text>
        ))}
        {yTicks.filter((v) => v !== 0 || axisY === plot.bottom).map((v) => (
          <text key={`ly${v}`} x={Math.max(axisX - 12, FONT * 0.6)} y={py(v) + FONT * 0.35} textAnchor={axisX - 12 < FONT * 2 ? "start" : "end"}>{tickLabel(v)}</text>
        ))}
        <text x={plot.right - 4} y={axisY - 12} textAnchor="end" fontStyle="italic">x</text>
        <text x={axisX + 12} y={plot.top + FONT} fontStyle="italic">y</text>
      </g>
      <g clipPath={`url(#${clip})`} fill="none" strokeWidth={4.5} strokeLinejoin="round" strokeLinecap="round">
        {shown.map((f, i) =>
          f.pieces.map((piece, j) => (
            <polyline key={`${i}-${j}`} stroke={pageInk(f.colour)} points={piece.map(([a, b]) => `${px(a).toFixed(1)},${py(b).toFixed(1)}`).join(" ")} />
          )),
        )}
      </g>
      <g fontSize={FONT * 0.9} className="graph-legend">
        {shown.map((f, i) => (
          <text key={i} x={plot.left + 14} y={plot.top + FONT * (i + 1.1)} fill={pageInk(f.colour)}>
            {/^\s*(y|[a-z]\s*\(\s*x\s*\))\s*=/i.test(f.expression) ? f.expression.trim() : `y = ${f.expression.trim()}`}
          </text>
        ))}
      </g>
    </svg>
  );
}

function GraphEditor({
  graph,
  read,
  aspect,
  label,
  onChange,
  onClose,
  onDelete,
}: {
  graph: PageGraph;
  read: ReadResult[];
  aspect: number;
  label: string;
  onChange: (change: Partial<PageGraph>) => void;
  onClose: () => void;
  onDelete: () => void;
}) {
  const { t } = useLanguage();
  const g = t.workspace.graph;
  const first = useRef<HTMLInputElement>(null);
  const auto = graph.yMin === null || graph.yMax === null;

  // A fresh graph opens ready to type into.
  useEffect(() => {
    if (!graph.functions[0].expression) first.current?.focus();
    // Only when it opens, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setFunction = (i: number, change: Partial<PageGraph["functions"][number]>) =>
    onChange({ functions: graph.functions.map((f, j) => (j === i ? { ...f, ...change } : f)) });

  const error = (r: ReadResult, expression: string) => {
    if (r.ok || !expression.trim()) return null;
    if (r.reason === "unknownName") return g.unknownName(r.name);
    return r.reason === "unclosed" ? g.unclosed : g.unreadable;
  };

  const sizes = Object.entries(GRAPH_SIZES) as [keyof typeof GRAPH_SIZES, number][];

  return (
    <div
      className={`page-text-editor page-graph-editor${graph.x + graph.width > 0.75 && graph.x > 0.3 ? " to-left" : ""}${(graph.y + graph.height) / aspect > 0.6 ? " above" : ""}`}
      role="group"
      aria-label={label}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      {graph.functions.map((f, i) => {
        const problem = error(read[i], f.expression);
        return (
          <div key={i} className="graph-function">
            <ColourPicker value={f.colour} onChange={(colour) => setFunction(i, { colour })} />
            <input
              ref={i === 0 ? first : undefined}
              type="text"
              className="graph-expression"
              value={f.expression}
              placeholder={g.placeholder}
              aria-label={g.functionN(i + 1)}
              aria-invalid={!!problem}
              spellCheck={false}
              autoComplete="off"
              maxLength={200}
              onChange={(e) => setFunction(i, { expression: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") onClose();
              }}
            />
            {graph.functions.length > 1 && (
              <button
                type="button"
                className="icon-button"
                aria-label={g.removeFunction}
                title={g.removeFunction}
                onClick={() => onChange({ functions: graph.functions.filter((_, j) => j !== i) })}
              >
                <X size={16} strokeWidth={ICON_STROKE} aria-hidden />
              </button>
            )}
            {problem && <span className="graph-problem">{problem}</span>}
          </div>
        );
      })}
      {graph.functions.length < GRAPH_FUNCTIONS && (
        <button
          type="button"
          className="button-quiet small-button graph-add"
          onClick={() => onChange({ functions: [...graph.functions, { expression: "", colour: nextColour(graph) }] })}
        >
          <Plus size={16} strokeWidth={ICON_STROKE} aria-hidden />
          {g.addFunction}
        </button>
      )}
      <p className="graph-help">{g.help}</p>

      <div className="graph-range">
        <span>x</span>
        <NumberField label={g.xFrom} value={graph.xMin} onCommit={(xMin) => onChange({ xMin })} />
        <span>{g.to}</span>
        <NumberField label={g.xTo} value={graph.xMax} onCommit={(xMax) => onChange({ xMax })} />
      </div>
      <div className="graph-range">
        <span>y</span>
        <label className="graph-check">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => {
              if (e.target.checked) onChange({ yMin: null, yMax: null });
              else {
                // Start the student's own range from what Auto was showing,
                // rounded, so switching it off does not make the graph jump.
                const r = autoRange(read.map((r) => (r.ok && graph.xMax > graph.xMin ? sample(r.fn, { min: graph.xMin, max: graph.xMax }) : [])));
                onChange({ yMin: Math.floor(r.min), yMax: Math.ceil(r.max) });
              }
            }}
          />
          {g.auto}
        </label>
        {!auto && (
          <>
            <NumberField label={g.yFrom} value={graph.yMin!} onCommit={(yMin) => onChange({ yMin })} />
            <span>{g.to}</span>
            <NumberField label={g.yTo} value={graph.yMax!} onCommit={(yMax) => onChange({ yMax })} />
          </>
        )}
      </div>
      {(graph.xMax <= graph.xMin || (!auto && graph.yMax! <= graph.yMin!)) && <span className="graph-problem">{g.rangeBackwards}</span>}

      <div className="page-text-actions">
        <div className="segmented" role="group" aria-label={t.math.size}>
          {sizes.map(([name, width]) => (
            <button
              key={name}
              type="button"
              className={Math.abs(graph.width - width) < 0.001 ? "active" : ""}
              aria-pressed={Math.abs(graph.width - width) < 0.001}
              onClick={() => onChange({ width, height: Math.round(width * GRAPH_ASPECT * 10_000) / 10_000 })}
            >
              {t.math.sizes[name]}
            </button>
          ))}
        </div>
        <label className="graph-check">
          <input type="checkbox" checked={graph.grid} onChange={(e) => onChange({ grid: e.target.checked })} />
          {g.grid}
        </label>
        <button type="button" className="icon-button" onClick={onDelete} aria-label={g.delete} title={g.delete}>
          <Trash2 size={16} strokeWidth={ICON_STROKE} aria-hidden />
        </button>
        <button type="button" className="button small-button" onClick={onClose}>
          {t.math.done}
        </button>
      </div>
    </div>
  );
}

// A second curve on the same axes should not come out in the first one's colour.
const CURVE_COLOURS: InkColour[] = ["blue", "red", "green", "purple", "orange", "teal"];
function nextColour(graph: PageGraph): InkColour {
  const used = new Set(graph.functions.map((f) => f.colour));
  return CURVE_COLOURS.find((c) => !used.has(c)) ?? "ink";
}

/**
 * A number box that lets the student type through in-between states -- "-",
 * "0." -- and only hands a number on once it is one.
 */
// German students type a decimal comma: "0,5" is 0.5, as it is in the boxes.
const readNumber = (text: string) => (text.trim() ? Number(text.trim().replace(",", ".").replace("−", "-")) : NaN);

function NumberField({ label, value, onCommit }: { label: string; value: number; onCommit: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  const editing = useRef(false);
  // Follows changes made elsewhere (Undo), unless it already says that number.
  // Read the way the box reads it: comparing with Number() saw "0,5" as not
  // 0.5, and rewrote it to "0.5" under the student's fingers as they typed.
  // While the box has focus what they typed stays as it is.
  useEffect(() => {
    setText((current) => (editing.current || readNumber(current) === value ? current : String(value)));
  }, [value]);
  return (
    <input
      type="text"
      inputMode="decimal"
      className="graph-number"
      aria-label={label}
      value={text}
      onFocus={() => (editing.current = true)}
      onBlur={() => {
        editing.current = false;
        // Something left half-typed ("-", "0,") goes back to the number in use.
        setText((current) => (readNumber(current) === value ? current : String(value)));
      }}
      onChange={(e) => {
        setText(e.target.value);
        const n = readNumber(e.target.value);
        if (Number.isFinite(n) && Math.abs(n) <= 1e6) onCommit(n);
      }}
    />
  );
}
