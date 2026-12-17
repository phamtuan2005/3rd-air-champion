import { isStroke, type Annotation, type BoardEdge, type BoardNode, type DiagramBoard, type NodeShape, type Stroke } from "@tilearn/shared";

// The sums behind the workspace, kept out of the components so they can be
// tested without a browser.

/** Short and random: ids only have to be unique within one material. */
export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

// Four decimals of a page width is about a tenth of a pixel on a 1000 px page,
// which no one can see, and it keeps a long lecture's ink small on disk.
export const round = (n: number) => Math.round(n * 10_000) / 10_000;

/**
 * Adds a point to a stroke unless it is too close to the last one to matter.
 * A pen fires far more events than a line needs, and every one is saved.
 */
export function addPoint(points: number[], x: number, y: number, minGap = 0.0015): number[] {
  const n = points.length;
  if (n >= 2 && Math.hypot(x - points[n - 2], y - points[n - 1]) < minGap) return points;
  return [...points, round(x), round(y)];
}

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Whether the eraser at (x, y) with this radius touches the stroke. */
export function touchesStroke(stroke: Pick<Stroke, "points" | "width">, x: number, y: number, radius: number): boolean {
  const { points } = stroke;
  const reach = radius + stroke.width / 2;
  if (points.length === 2) return Math.hypot(x - points[0], y - points[1]) <= reach;
  for (let i = 0; i + 3 < points.length; i += 2) {
    if (distanceToSegment(x, y, points[i], points[i + 1], points[i + 2], points[i + 3]) <= reach) return true;
  }
  return false;
}

/** The SVG path for a stroke. A single tap becomes a dot rather than nothing. */
export function strokePath(points: number[]): string {
  if (points.length < 2) return "";
  if (points.length === 2) return `M${points[0]} ${points[1]}l0.0001 0`;
  let d = `M${points[0]} ${points[1]}`;
  for (let i = 2; i + 1 < points.length; i += 2) d += `L${points[i]} ${points[i + 1]}`;
  return d;
}

// ---- Zoom -------------------------------------------------------------------

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 5;

// A mouse wheel notch is about 100 of deltaY: this makes it roughly 20%.
// (0.01 made one notch nearly triple the size.) A trackpad pinch sends many
// small deltas, so it still feels smooth.
export const WHEEL_ZOOM = 0.002;

export const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 100) / 100));

/** The next stop on the + and − buttons, so repeated presses land on round numbers. */
export function stepZoom(zoom: number, direction: 1 | -1): number {
  const stops = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
  if (direction > 0) return stops.find((s) => s > zoom + 0.001) ?? MAX_ZOOM;
  return [...stops].reverse().find((s) => s < zoom - 0.001) ?? MIN_ZOOM;
}

/**
 * Where the scroll has to go for the point under the cursor to stay under the
 * cursor after zooming. Without this, zooming with the wheel throws the student
 * back to the top-left corner of whatever they were reading.
 */
export function scrollAfterZoom(scroll: number, pointer: number, oldZoom: number, newZoom: number): number {
  return Math.max(0, ((scroll + pointer) / oldZoom) * newZoom - pointer);
}

// ---- Boards -----------------------------------------------------------------

export interface Size {
  width: number;
  height: number;
}

const DEFAULT_SIZE: Size = { width: 140, height: 44 };

/** The node an arrow leaves from, found by walking edges back. Null for a loose node. */
function parentOf(board: DiagramBoard, nodeId: string): BoardNode | undefined {
  const edge = board.edges.find((e) => e.to === nodeId);
  return edge && board.nodes.find((n) => n.id === edge.from);
}

/** The first node of a mind map: the one nothing points to that was made first. */
export function rootOf(board: DiagramBoard): BoardNode | undefined {
  const pointedTo = new Set(board.edges.map((e) => e.to));
  return board.nodes.find((n) => !pointedTo.has(n.id)) ?? board.nodes[0];
}

const childrenOf = (board: DiagramBoard, nodeId: string) =>
  board.edges.filter((e) => e.from === nodeId).map((e) => board.nodes.find((n) => n.id === e.to)).filter((n): n is BoardNode => !!n);

/**
 * Where a new branch goes. A mind map grows outwards from its centre: children
 * of the centre go right, each branch keeps growing the way it already points,
 * and a new child sits under its brothers and sisters rather than on top of one.
 * A flow diagram grows downwards, one step under the last.
 */
export function childPosition(board: DiagramBoard, parentId: string): { x: number; y: number } {
  const parent = board.nodes.find((n) => n.id === parentId);
  if (!parent) return { x: 0, y: 0 };
  const children = childrenOf(board, parentId);

  if (board.kind === "flow") {
    if (children.length === 0) return { x: parent.x, y: parent.y + 110 };
    const right = Math.max(...children.map((c) => c.x));
    return { x: right + 200, y: children[0].y };
  }

  const root = rootOf(board);
  const direction = !root || parent.id === root.id ? 1 : Math.sign(parent.x - root.x) || 1;
  const x = parent.x + direction * 230;
  if (children.length === 0) return { x, y: parent.y };
  return { x, y: Math.max(...children.map((c) => c.y)) + 64 };
}

/** A sibling goes where its parent's next child would. A node with no parent gets one below it. */
export function siblingPosition(board: DiagramBoard, nodeId: string): { parentId: string | null; x: number; y: number } {
  const parent = parentOf(board, nodeId);
  if (parent) return { parentId: parent.id, ...childPosition(board, parent.id) };
  const node = board.nodes.find((n) => n.id === nodeId);
  return { parentId: null, x: node?.x ?? 0, y: (node?.y ?? 0) + 90 };
}

/**
 * Where a line from a box's centre towards (tx, ty) crosses the box's edge, so
 * an arrow stops at the box rather than running under it to the middle. A
 * decision is a diamond inside its box, so its arrows stop at the diamond, not
 * at the empty corners around it.
 */
export function edgeOfBox(
  center: { x: number; y: number },
  size: Size,
  tx: number,
  ty: number,
  gap = 4,
  shape: NodeShape = "box",
): { x: number; y: number } {
  const dx = tx - center.x;
  const dy = ty - center.y;
  if (dx === 0 && dy === 0) return center;
  const halfW = size.width / 2 + gap;
  const halfH = size.height / 2 + gap;
  const scale =
    shape === "decision"
      ? 1 / (Math.abs(dx) / halfW + Math.abs(dy) / halfH)
      : Math.min(dx === 0 ? Infinity : halfW / Math.abs(dx), dy === 0 ? Infinity : halfH / Math.abs(dy));
  return { x: center.x + dx * scale, y: center.y + dy * scale };
}

/** The drawn line for an edge: a gentle curve on a mind map, straight on a flow diagram. */
export function edgePath(
  kind: DiagramBoard["kind"],
  from: BoardNode,
  to: BoardNode,
  sizes: Record<string, Size>,
): { d: string; mid: { x: number; y: number } } {
  const fromSize = sizes[from.id] ?? DEFAULT_SIZE;
  const toSize = sizes[to.id] ?? DEFAULT_SIZE;
  if (kind === "mindmap") {
    // Leave from the side facing the child, like a branch.
    const direction = to.x >= from.x ? 1 : -1;
    const start = { x: from.x + (direction * fromSize.width) / 2, y: from.y };
    const end = { x: to.x - (direction * toSize.width) / 2, y: to.y };
    const bend = (end.x - start.x) / 2;
    return {
      d: `M${start.x} ${start.y}C${start.x + bend} ${start.y} ${end.x - bend} ${end.y} ${end.x} ${end.y}`,
      mid: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
    };
  }
  const start = edgeOfBox(from, fromSize, to.x, to.y, 4, from.shape);
  const end = edgeOfBox(to, toSize, from.x, from.y, 6, to.shape);
  return { d: `M${start.x} ${start.y}L${end.x} ${end.y}`, mid: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 } };
}

/** Removes a node and every arrow to or from it, so none is left pointing at nothing. */
export function withoutNode(board: DiagramBoard, nodeId: string): DiagramBoard {
  return {
    ...board,
    nodes: board.nodes.filter((n) => n.id !== nodeId),
    edges: board.edges.filter((e) => e.from !== nodeId && e.to !== nodeId),
  };
}

/** Adds an arrow unless the same one is already there, or it would point at itself. */
export function withEdge(board: DiagramBoard, edge: BoardEdge): DiagramBoard {
  if (edge.from === edge.to) return board;
  const exists = board.edges.some(
    (e) => (e.from === edge.from && e.to === edge.to) || (board.kind === "mindmap" && e.from === edge.to && e.to === edge.from),
  );
  return exists ? board : { ...board, edges: [...board.edges, edge] };
}

/** The view that shows every node, for the Fit button and a board's first open. */
export function fitView(
  nodes: BoardNode[],
  sizes: Record<string, Size>,
  viewport: Size,
  // Enough to clear the toolbars floating over the top of the board.
  padding = 72,
): { x: number; y: number; scale: number } {
  if (nodes.length === 0) return { x: viewport.width / 2, y: viewport.height / 2, scale: 1 };
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const n of nodes) {
    const s = sizes[n.id] ?? DEFAULT_SIZE;
    left = Math.min(left, n.x - s.width / 2);
    right = Math.max(right, n.x + s.width / 2);
    top = Math.min(top, n.y - s.height / 2);
    bottom = Math.max(bottom, n.y + s.height / 2);
  }
  const scale = Math.min(
    1.25,
    Math.max(0.2, Math.min((viewport.width - 2 * padding) / (right - left), (viewport.height - 2 * padding) / (bottom - top))),
  );
  return {
    x: viewport.width / 2 - ((left + right) / 2) * scale,
    y: viewport.height / 2 - ((top + bottom) / 2) * scale,
    scale,
  };
}

// ---- Lasso ------------------------------------------------------------------

/** Even-odd ray casting. The polygon is flattened [x0, y0, x1, y1, ...]. */
export function insidePolygon(x: number, y: number, polygon: number[]): boolean {
  let inside = false;
  const n = polygon.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = polygon[2 * i];
    const yi = polygon[2 * i + 1];
    const xj = polygon[2 * j];
    const yj = polygon[2 * j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * What a lasso loop catches. A stroke counts when most of it is inside, so a
 * loop drawn a little carelessly round a word still takes the underline that
 * pokes out of it, and one that clips the end of a long line does not.
 */
export function lassoPicks(annotations: Annotation[], polygon: number[]): string[] {
  if (polygon.length < 6) return [];
  return annotations
    .filter((a) => {
      if (!isStroke(a)) return insidePolygon(a.x, a.y, polygon);
      const n = a.points.length / 2;
      let hits = 0;
      for (let i = 0; i < a.points.length; i += 2) if (insidePolygon(a.points[i], a.points[i + 1], polygon)) hits++;
      return hits / n > 0.5;
    })
    .map((a) => a.id);
}

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// A note is drawn as a small card at its point; this is roughly its size on a
// page, as a fraction of the page width.
const NOTE_SIZE = { width: 0.2, height: 0.05 };

export function boundsOf(annotations: Annotation[]): Bounds | null {
  if (annotations.length === 0) return null;
  const b = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const a of annotations) {
    if (!isStroke(a)) {
      // A text box's real size depends on its words; a line of them at its
      // font size is a fair guess for where to draw the lasso's box.
      // A table's width is its own; each row is about two lines of its text
      // tall with the cell padding, which is close enough for the same box.
      // A graph knows its own size exactly. A molecule's height depends on its
      // shape; three quarters of its width, plus the caption, is a fair guess.
      const size =
        a.kind === "text"
          ? { width: Math.min(0.5, a.text.length * a.size * 0.5), height: a.size * 1.5 }
          : a.kind === "table"
            ? { width: a.width, height: a.rows.length * a.size * 2.2 }
            : a.kind === "graph"
              ? { width: a.width, height: a.height }
              : a.kind === "molecule"
                ? { width: a.width, height: a.width * 0.75 + 0.04 }
                : NOTE_SIZE;
      b.left = Math.min(b.left, a.x);
      b.top = Math.min(b.top, a.y);
      b.right = Math.max(b.right, a.x + size.width);
      b.bottom = Math.max(b.bottom, a.y + size.height);
      continue;
    }
    const pad = a.width / 2;
    for (let i = 0; i < a.points.length; i += 2) {
      b.left = Math.min(b.left, a.points[i] - pad);
      b.right = Math.max(b.right, a.points[i] + pad);
      b.top = Math.min(b.top, a.points[i + 1] - pad);
      b.bottom = Math.max(b.bottom, a.points[i + 1] + pad);
    }
  }
  return b;
}

export function moved(annotation: Annotation, dx: number, dy: number): Annotation {
  if (!isStroke(annotation)) return { ...annotation, x: round(annotation.x + dx), y: round(annotation.y + dy) };
  return { ...annotation, points: annotation.points.map((p, i) => round(p + (i % 2 === 0 ? dx : dy))) };
}

// ---- Auto-align -------------------------------------------------------------

// A fortieth of the page width: about 5 mm on A4, the size of a square on
// squared paper, so things line up with what a student would rule by hand.
export const GRID_STEP = 1 / 40;
// How close, as a fraction of the page width, a corner has to come to another
// thing's edge to line up with it rather than with the grid. Under half a grid
// step, or nudging along by one step could be pulled straight back.
const ALIGN_REACH = 0.008;

/** The grid line nearest to `value`. */
export const onGrid = (value: number) => round(Math.round(value / GRID_STEP) * GRID_STEP);

function nearestEdge(value: number, edges: number[]): number | null {
  let best: number | null = null;
  for (const edge of edges) {
    if (Math.abs(edge - value) <= ALIGN_REACH && (best === null || Math.abs(edge - value) < Math.abs(best - value))) best = edge;
  }
  return best;
}

/**
 * Where a text box, table or note lands with auto-align on. Lining up with
 * something already on the page beats the grid: two text boxes placed by eye
 * before auto-align was switched on are rarely on a grid line, and the next one
 * should still sit under them, not a millimetre off.
 */
export function aligned(x: number, y: number, others: { x: number; y: number }[]): [number, number] {
  return [nearestEdge(x, others.map((o) => o.x)) ?? onGrid(x), nearestEdge(y, others.map((o) => o.y)) ?? onGrid(y)];
}

// ---- Measuring --------------------------------------------------------------

/** A dimension line: from one edge to the other along one axis, drawn across at `at`. */
export interface Span {
  from: number;
  to: number;
  at: number;
}

/**
 * The gaps between two boxes, edge to edge: across, from the right side of
 * the left one to the left side of the right one, and down likewise. Boxes
 * that overlap along an axis have no gap along it, so that line is null. Each
 * line is drawn through the middle of where the boxes overlap the other way,
 * or, where they do not, through the middle of the first of the two.
 */
export function gapsBetween(a: Bounds, b: Bounds): { across: Span | null; down: Span | null } {
  const [left, right] = a.left <= b.left ? [a, b] : [b, a];
  const [upper, lower] = a.top <= b.top ? [a, b] : [b, a];
  const overlapTop = Math.max(a.top, b.top);
  const overlapBottom = Math.min(a.bottom, b.bottom);
  const overlapLeft = Math.max(a.left, b.left);
  const overlapRight = Math.min(a.right, b.right);
  return {
    across:
      right.left > left.right
        ? { from: left.right, to: right.left, at: overlapTop < overlapBottom ? (overlapTop + overlapBottom) / 2 : (left.top + left.bottom) / 2 }
        : null,
    down:
      lower.top > upper.bottom
        ? { from: upper.bottom, to: lower.top, at: overlapLeft < overlapRight ? (overlapLeft + overlapRight) / 2 : (upper.left + upper.right) / 2 }
        : null,
  };
}

/**
 * Centimetres to one decimal, the way the student's language writes them: a
 * millimetre is as fine as anyone measures by hand, and German wants a comma.
 */
export function formatCm(cm: number, locale: string): string {
  return `${new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(cm)} cm`;
}

// ---- Ruler ------------------------------------------------------------------

/** A straight edge: a point on it and its direction (a unit vector). */
export interface Edge {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** The ruler's two long edges, from its centre, angle (degrees) and thickness, all in screen pixels. */
export function rulerEdges(cx: number, cy: number, angle: number, thickness: number): [Edge, Edge] {
  const r = (angle * Math.PI) / 180;
  const dx = Math.cos(r);
  const dy = Math.sin(r);
  // The normal, pointing to the ruler's "bottom" side.
  const nx = -dy;
  const ny = dx;
  const h = thickness / 2;
  return [
    { x: cx - nx * h, y: cy - ny * h, dx, dy },
    { x: cx + nx * h, y: cy + ny * h, dx, dy },
  ];
}

export function projectOnto(x: number, y: number, edge: Edge): { x: number; y: number } {
  const t = (x - edge.x) * edge.dx + (y - edge.y) * edge.dy;
  return { x: edge.x + t * edge.dx, y: edge.y + t * edge.dy };
}

/** The edge a pen touching down at (x, y) should follow: the nearer one, if it is within reach. */
export function edgeNear(x: number, y: number, edges: Edge[], reach: number): Edge | null {
  let best: Edge | null = null;
  let bestDistance = reach;
  for (const edge of edges) {
    const p = projectOnto(x, y, edge);
    const distance = Math.hypot(x - p.x, y - p.y);
    if (distance <= bestDistance) {
      best = edge;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Turning the ruler clicks onto the angles people rule lines at (flat, upright
 * and the diagonals) when it comes within a couple of degrees of one, which a
 * hand on a trackpad would otherwise never quite hit.
 */
export function snapAngle(angle: number, within = 2): number {
  const normal = ((angle % 360) + 360) % 360;
  const nearest = Math.round(normal / 45) * 45;
  return Math.abs(normal - nearest) <= within ? nearest % 360 : normal;
}
