import { INK_COLOURS, NODE_SHAPES, type BoardNode, type DiagramBoard, type NodeShape } from "@tilearn/shared";
import { GitBranchPlus, Maximize, Plus, Trash2, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Rich } from "../components/Rich";
import { useLanguage } from "../i18n";
import { ICON_STROKE } from "../icons";
import { WHEEL_ZOOM, childPosition, edgePath, fitView, newId, round, siblingPosition, withEdge, withoutNode, type Size } from "./geometry";

interface Props {
  board: DiagramBoard;
  onChange: (next: DiagramBoard, key?: string | null) => void;
}

type Selection = { type: "node"; id: string } | { type: "edge"; id: string } | null;

interface View {
  x: number;
  y: number;
  scale: number;
}

const MIN_SCALE = 0.2;
const MAX_SCALE = 3;
const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));


/**
 * A mind map or a flow diagram: boxes the student writes in, moves around and
 * joins up. The board is endless; the view is where the student has panned
 * and zoomed to, and is not saved with it.
 */
export function DiagramCanvas({ board, onChange }: Props) {
  const { t } = useLanguage();
  const canvas = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const [selected, setSelected] = useState<Selection>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [sizes, setSizes] = useState<Record<string, Size>>({});
  const [link, setLink] = useState<{ from: string; x: number; y: number } | null>(null);
  const fitted = useRef(false);
  const flow = board.kind === "flow";

  // The latest board, for handlers that outlive the render that made them
  // (a drag keeps running across many renders).
  const latest = useRef(board);
  latest.current = board;

  // ---- Measuring ------------------------------------------------------------

  // Arrows need to know how big each box came out, which depends on its text.
  const observer = useRef<ResizeObserver | null>(null);
  useEffect(() => {
    observer.current = new ResizeObserver((entries) => {
      setSizes((current) => {
        const next = { ...current };
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          next[el.dataset.node!] = { width: el.offsetWidth, height: el.offsetHeight };
        }
        return next;
      });
    });
    canvas.current!.querySelectorAll<HTMLElement>("[data-node]").forEach((el) => observer.current!.observe(el));
    return () => observer.current?.disconnect();
  }, []);
  const measure = (el: HTMLDivElement | null) => {
    if (el) observer.current?.observe(el);
  };

  function viewport(): Size {
    const el = canvas.current!;
    return { width: el.clientWidth, height: el.clientHeight };
  }

  // Open on the whole board, once the boxes have been measured. Not while the
  // board is hidden (on a phone it sits behind the document until the student
  // switches over): everything measures 0 there, and the fit came out as a
  // speck in the corner. The boxes resize when it shows, which runs this again.
  useLayoutEffect(() => {
    if (fitted.current || !canvas.current?.clientWidth) return;
    if (board.nodes.length > 0 && board.nodes.some((n) => !sizes[n.id]?.width)) return;
    fitted.current = true;
    setView(fitView(board.nodes, sizes, viewport()));
  }, [board.nodes, sizes]);

  const toBoard = (clientX: number, clientY: number) => {
    const rect = canvas.current!.getBoundingClientRect();
    return { x: (clientX - rect.left - view.x) / view.scale, y: (clientY - rect.top - view.y) / view.scale };
  };

  // ---- Changing the board ---------------------------------------------------

  function addNode(at: { x: number; y: number }, from: string | null, text = "", shape?: NodeShape): string {
    const current = latest.current;
    const parent = from ? current.nodes.find((n) => n.id === from) : undefined;
    const node: BoardNode = {
      id: newId(),
      x: round(at.x),
      y: round(at.y),
      text,
      // A branch takes its parent's colour, so each arm of a mind map reads as
      // one colour; the centre's own colour is for the centre only.
      colour: parent && current.edges.some((e) => e.to === parent.id) ? parent.colour : "ink",
      shape: shape ?? (flow ? "box" : "rounded"),
    };
    let next: DiagramBoard = { ...current, nodes: [...current.nodes, node] };
    if (from) next = withEdge(next, { id: newId(), from, to: node.id, label: "" });
    onChange(next);
    setSelected({ type: "node", id: node.id });
    if (!text) setEditing(node.id);
    return node.id;
  }

  function addChild(nodeId: string) {
    addNode(childPosition(latest.current, nodeId), nodeId);
  }

  function addSibling(nodeId: string) {
    const { parentId, ...at } = siblingPosition(latest.current, nodeId);
    addNode(at, parentId);
  }

  function updateNode(id: string, change: Partial<BoardNode>, key: string | null = null) {
    const current = latest.current;
    onChange({ ...current, nodes: current.nodes.map((n) => (n.id === id ? { ...n, ...change } : n)) }, key);
  }

  function removeSelected() {
    if (!selected) return;
    const current = latest.current;
    if (selected.type === "node") onChange(withoutNode(current, selected.id));
    else onChange({ ...current, edges: current.edges.filter((e) => e.id !== selected.id) });
    setSelected(null);
    canvas.current?.focus();
  }

  // ---- Pointer: panning, dragging, linking ----------------------------------

  const gesture = useRef<
    | { kind: "pan"; startX: number; startY: number; view: View }
    | { kind: "drag"; id: string; startX: number; startY: number; nodeX: number; nodeY: number; key: string; moved: boolean }
    | { kind: "link"; from: string }
    | null
  >(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; view: View; mid: { x: number; y: number } } | null>(null);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch") {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.current.size === 2) {
        const [a, b] = [...touches.current.values()];
        const rect = canvas.current!.getBoundingClientRect();
        pinch.current = {
          distance: Math.hypot(a.x - b.x, a.y - b.y),
          view,
          mid: { x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top },
        };
        gesture.current = null;
        return;
      }
    }
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest("textarea, input, button, .canvas-toolbar, .selection-bar")) return;

    const handle = target.closest<HTMLElement>("[data-handle]");
    const nodeEl = target.closest<HTMLElement>("[data-node]");
    const edgeEl = target.closest<SVGElement>("[data-edge]");
    canvas.current!.focus({ preventScroll: true });

    if (handle) {
      canvas.current!.setPointerCapture(event.pointerId);
      const from = handle.dataset.handle!;
      gesture.current = { kind: "link", from };
      setLink({ from, ...toBoard(event.clientX, event.clientY) });
      return;
    }
    if (nodeEl) {
      const id = nodeEl.dataset.node!;
      if (editing === id) return;
      const node = board.nodes.find((n) => n.id === id)!;
      setSelected({ type: "node", id });
      if (editing) setEditing(null);
      gesture.current = { kind: "drag", id, startX: event.clientX, startY: event.clientY, nodeX: node.x, nodeY: node.y, key: `move-${newId()}`, moved: false };
      return;
    }
    if (edgeEl) {
      setSelected({ type: "edge", id: edgeEl.dataset.edge! });
      setEditing(null);
      return;
    }
    setSelected(null);
    setEditing(null);
    canvas.current!.setPointerCapture(event.pointerId);
    gesture.current = { kind: "pan", startX: event.clientX, startY: event.clientY, view };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (touches.current.has(event.pointerId)) {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinch.current && touches.current.size === 2) {
        const [a, b] = [...touches.current.values()];
        const { distance, view: from, mid } = pinch.current;
        const scale = clampScale(from.scale * (Math.hypot(a.x - b.x, a.y - b.y) / distance));
        setView({ scale, x: mid.x - ((mid.x - from.x) / from.scale) * scale, y: mid.y - ((mid.y - from.y) / from.scale) * scale });
        return;
      }
    }
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "pan") {
      setView({ ...g.view, x: g.view.x + event.clientX - g.startX, y: g.view.y + event.clientY - g.startY });
    } else if (g.kind === "drag") {
      const dx = (event.clientX - g.startX) / view.scale;
      const dy = (event.clientY - g.startY) / view.scale;
      // A few pixels of wobble in a click is not a move.
      if (!g.moved && Math.hypot(dx, dy) * view.scale < 4) return;
      // Only held on to once it is really a drag. Holding on from the press
      // sent the second click of a double-click to the board instead of the
      // box, so double-clicking a box never opened it for writing.
      if (!g.moved) canvas.current!.setPointerCapture(event.pointerId);
      g.moved = true;
      updateNode(g.id, { x: round(g.nodeX + dx), y: round(g.nodeY + dy) }, g.key);
    } else {
      setLink((current) => current && { ...current, ...toBoard(event.clientX, event.clientY) });
    }
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    touches.current.delete(event.pointerId);
    if (touches.current.size < 2) pinch.current = null;
    const g = gesture.current;
    gesture.current = null;
    if (g?.kind !== "link") return;
    setLink(null);
    // Dropped on another box: join the two. Dropped on empty board: a new box
    // there, already joined, the quickest way to grow a map by hand.
    const under = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-node]");
    const at = toBoard(event.clientX, event.clientY);
    if (under && under.dataset.node !== g.from) {
      onChange(withEdge(latest.current, { id: newId(), from: g.from, to: under.dataset.node!, label: "" }));
    } else if (!under) {
      const from = latest.current.nodes.find((n) => n.id === g.from);
      if (from && Math.hypot(at.x - from.x, at.y - from.y) > 60) addNode(at, g.from);
    }
  }

  function onDoubleClick(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (target.closest("textarea, input, button, .canvas-toolbar, .selection-bar")) return;
    const nodeEl = target.closest<HTMLElement>("[data-node]");
    if (nodeEl) {
      setEditing(nodeEl.dataset.node!);
      return;
    }
    if (target.closest("[data-edge]")) return;
    addNode(toBoard(event.clientX, event.clientY), null);
  }

  // The wheel pans, like a map; Ctrl + wheel and a trackpad pinch zoom.
  useEffect(() => {
    const el = canvas.current!;
    const onWheel = (event: WheelEvent) => {
      if ((event.target as HTMLElement).closest("textarea")) return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      setView((v) => {
        if (!event.ctrlKey && !event.metaKey) return { ...v, x: v.x - event.deltaX, y: v.y - event.deltaY };
        const scale = clampScale(v.scale * Math.exp(-event.deltaY * WHEEL_ZOOM));
        const px = event.clientX - rect.left;
        const py = event.clientY - rect.top;
        return { scale, x: px - ((px - v.x) / v.scale) * scale, y: py - ((py - v.y) / v.scale) * scale };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  function zoomBy(factor: number) {
    const { width, height } = viewport();
    setView((v) => {
      const scale = clampScale(v.scale * factor);
      return { scale, x: width / 2 - ((width / 2 - v.x) / v.scale) * scale, y: height / 2 - ((height / 2 - v.y) / v.scale) * scale };
    });
  }

  // ---- Keyboard -------------------------------------------------------------

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("textarea, input")) return;
    const node = selected?.type === "node" ? selected.id : null;
    if ((event.key === "Delete" || event.key === "Backspace") && selected) {
      event.preventDefault();
      removeSelected();
    } else if (event.key === "Tab" && node) {
      event.preventDefault();
      addChild(node);
    } else if (event.key === "Enter" && node) {
      event.preventDefault();
      if (flow) addChild(node);
      else addSibling(node);
    } else if (event.key === "F2" && node) {
      event.preventDefault();
      setEditing(node);
    } else if (event.key === "Escape") {
      setSelected(null);
    }
  }

  // ---- Drawing --------------------------------------------------------------

  const byId = new Map(board.nodes.map((n) => [n.id, n]));
  const selectedNode = selected?.type === "node" ? byId.get(selected.id) : undefined;
  const selectedEdge = selected?.type === "edge" ? board.edges.find((e) => e.id === selected.id) : undefined;
  const arrow = `arrow-${board.id}`;
  const linkFrom = link && byId.get(link.from);

  return (
    <div
      ref={canvas}
      className={`diagram diagram-${board.kind}`}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
    >
      <div className="diagram-layer" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
        <svg className="diagram-edges" aria-hidden>
          <defs>
            <marker id={arrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" className="arrow-head" />
            </marker>
          </defs>
          {board.edges.map((edge) => {
            const from = byId.get(edge.from);
            const to = byId.get(edge.to);
            if (!from || !to) return null;
            const { d } = edgePath(board.kind, from, to, sizes);
            return (
              <g key={edge.id} data-edge={edge.id} className={selected?.type === "edge" && selected.id === edge.id ? "edge selected" : "edge"}>
                <path d={d} className="edge-hit" />
                <path d={d} className={`edge-line colour-${to.colour}`} markerEnd={flow ? `url(#${arrow})` : undefined} />
              </g>
            );
          })}
          {linkFrom && link && <path className="edge-line linking" d={`M${linkFrom.x} ${linkFrom.y}L${link.x} ${link.y}`} />}
        </svg>

        {flow &&
          board.edges.map((edge) => {
            const from = byId.get(edge.from);
            const to = byId.get(edge.to);
            if (!from || !to || !edge.label) return null;
            const { mid } = edgePath(board.kind, from, to, sizes);
            return (
              <span key={edge.id} className="edge-label" style={{ left: mid.x, top: mid.y }}>
                {edge.label}
              </span>
            );
          })}

        {board.nodes.map((node) => {
          const isSelected = selected?.type === "node" && selected.id === node.id;
          return (
            <div
              key={node.id}
              ref={measure}
              data-node={node.id}
              className={`node shape-${node.shape} colour-${node.colour}${isSelected ? " selected" : ""}`}
              style={{ left: node.x, top: node.y }}
            >
              {node.shape === "decision" && (
                <svg className="node-diamond" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                  <polygon points="50,1 99,50 50,99 1,50" />
                </svg>
              )}
              {editing === node.id ? (
                <NodeEditor
                  text={node.text}
                  onChange={(text) => updateNode(node.id, { text }, `text-${node.id}`)}
                  onDone={(then) => {
                    setEditing(null);
                    canvas.current?.focus({ preventScroll: true });
                    if (then === "child") addChild(node.id);
                  }}
                />
              ) : node.text ? (
                <span className="node-text">
                  <Rich inline>{node.text}</Rich>
                </span>
              ) : (
                <span className="node-text muted">{t.workspace.emptyNode}</span>
              )}
              {isSelected && editing !== node.id && (
                <span className="node-handle" data-handle={node.id} title={t.workspace.connect} aria-label={t.workspace.connect} />
              )}
            </div>
          );
        })}
      </div>

      <div className="canvas-toolbar">
        <button
          type="button"
          className="icon-button"
          title={t.workspace.addBox}
          aria-label={t.workspace.addBox}
          onClick={() => {
            const { width, height } = viewport();
            addNode({ x: (width / 2 - view.x) / view.scale, y: (height / 2 - view.y) / view.scale }, null);
          }}
        >
          <Plus size={18} strokeWidth={ICON_STROKE} aria-hidden />
        </button>
        <button type="button" className="icon-button" title={t.workspace.zoomOut} aria-label={t.workspace.zoomOut} onClick={() => zoomBy(1 / 1.25)}>
          <ZoomOut size={18} strokeWidth={ICON_STROKE} aria-hidden />
        </button>
        <button type="button" className="icon-button" title={t.workspace.zoomIn} aria-label={t.workspace.zoomIn} onClick={() => zoomBy(1.25)}>
          <ZoomIn size={18} strokeWidth={ICON_STROKE} aria-hidden />
        </button>
        <button type="button" className="icon-button" title={t.workspace.fit} aria-label={t.workspace.fit} onClick={() => setView(fitView(board.nodes, sizes, viewport()))}>
          <Maximize size={18} strokeWidth={ICON_STROKE} aria-hidden />
        </button>
      </div>

      {selectedNode && editing !== selectedNode.id && (
        <div className="selection-bar" role="toolbar">
          <div className="tool-group swatches" role="radiogroup" aria-label={t.workspace.colour}>
            {INK_COLOURS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={selectedNode.colour === c}
                className={`swatch board-swatch colour-${c}${selectedNode.colour === c ? " active" : ""}`}
                aria-label={t.workspace.colours[c]}
                title={t.workspace.colours[c]}
                onClick={() => updateNode(selectedNode.id, { colour: c })}
              />
            ))}
          </div>
          {flow && (
            <select
              aria-label={t.workspace.shape}
              title={t.workspace.shape}
              value={selectedNode.shape}
              onChange={(e) => updateNode(selectedNode.id, { shape: e.target.value as NodeShape })}
            >
              {NODE_SHAPES.map((s) => (
                <option key={s} value={s}>
                  {t.workspace.shapes[s]}
                </option>
              ))}
            </select>
          )}
          <button type="button" className="button-quiet small-button" onClick={() => addChild(selectedNode.id)}>
            <GitBranchPlus size={16} strokeWidth={ICON_STROKE} aria-hidden />
            {t.workspace.addChild[board.kind]}
          </button>
          {!flow && (
            <button type="button" className="button-quiet small-button" onClick={() => addSibling(selectedNode.id)}>
              {t.workspace.addSibling}
            </button>
          )}
          <button type="button" className="icon-button" onClick={removeSelected} title={t.workspace.delete} aria-label={t.workspace.delete}>
            <Trash2 size={16} strokeWidth={ICON_STROKE} aria-hidden />
          </button>
        </div>
      )}
      {selectedEdge && (
        <div className="selection-bar" role="toolbar">
          {flow && (
            <input
              type="text"
              value={selectedEdge.label}
              maxLength={200}
              placeholder={t.workspace.arrowLabelPlaceholder}
              aria-label={t.workspace.arrowLabel}
              onChange={(e) =>
                onChange(
                  { ...board, edges: board.edges.map((x) => (x.id === selectedEdge.id ? { ...x, label: e.target.value } : x)) },
                  `label-${selectedEdge.id}`,
                )
              }
            />
          )}
          <button type="button" className="icon-button" onClick={removeSelected} title={t.workspace.delete} aria-label={t.workspace.delete}>
            <Trash2 size={16} strokeWidth={ICON_STROKE} aria-hidden />
          </button>
        </div>
      )}

      <p className="diagram-help muted small">
        <Rich inline>{t.workspace.help[board.kind]}</Rich>
      </p>
    </div>
  );
}

function NodeEditor({ text, onChange, onDone }: { text: string; onChange: (text: string) => void; onDone: (then?: "child") => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    el.focus();
    el.select();
  }, []);
  // Grows with what is typed, so the box on the board is the size it will be.
  useLayoutEffect(() => {
    const el = box.current!;
    el.style.height = "0";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    event.stopPropagation();
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onDone();
    } else if (event.key === "Escape") {
      onDone();
    } else if (event.key === "Tab") {
      // Straight on to the next branch without touching the mouse.
      event.preventDefault();
      onDone("child");
    }
  }

  return (
    <textarea
      ref={box}
      className="node-editor"
      value={text}
      rows={1}
      maxLength={2000}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={() => onDone()}
    />
  );
}
