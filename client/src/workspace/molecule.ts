import type { MoleculeLookup, PageMolecule } from "@tilearn/shared";

// Drawing a molecule from its structure (SMILES), for the molecule tool.
//
// OpenChemLib does the drawing: a skeletal formula, laid out the way a
// textbook draws it. It is a megabyte of code, so it is fetched the first time
// a page has a molecule on it, not with the rest of the app.

type Chemistry = typeof import("openchemlib");
let loading: Promise<Chemistry> | null = null;

export function loadChemistry(): Promise<Chemistry> {
  loading ??= import("openchemlib").catch((error) => {
    // A failed download (offline for a moment) shouldn't stay failed until reload.
    loading = null;
    throw error;
  });
  return loading;
}

export interface Drawing {
  /** The picture, as an image address. */
  url: string;
  /** Height over width. */
  aspect: number;
  /** "C3H8O": the molecular formula, to check the drawing against. */
  formula: string;
  /** Carbons outside an aromatic ring: where a missing locant could have gone more than one way. */
  chainCarbons: number;
}

export type MoleculeStyle = PageMolecule["style"];
/**
 * How a lone pair is marked in a Lewis structure. Two dots is the English
 * convention; German schools draw a short bar (Valenzstrichformel). Taken
 * from the app's language, as each student's textbook draws it.
 */
export type PairMark = "dots" | "bars";

/**
 * The structure drawn in `ink` (the bonds and carbon; O, N and the other
 * elements keep their usual colours), or null if it can't be read:
 *
 * - skeletal: the line drawing chemists use, by OpenChemLib.
 * - lewis: every atom, hydrogens included, every bond as a line, and the
 *   lone pairs.
 * - condensed (the "simplified Lewis" option): each carbon or other atom
 *   with its hydrogens as one group (CH₃, CH₂, OH) and the bonds between
 *   the groups, no lone pairs.
 *
 * OpenChemLib can't draw lone pairs, so the two Lewis styles are drawn here
 * from its atom positions and bond orders.
 *
 * Shown as an <img>, never put into the page as markup: an image can't run
 * anything, whatever ends up in it.
 */
export function drawMolecule(chemistry: Chemistry, smiles: string, ink: string, style: MoleculeStyle = "skeletal", pairs: PairMark = "dots"): Drawing | null {
  try {
    const molecule = chemistry.Molecule.fromSmiles(smiles);
    if (molecule.getAllAtoms() === 0) return null;
    const svg = style === "skeletal" ? skeletal(molecule, ink) : groups(structureOf(chemistry, smiles, style), ink, style, pairs);
    const size = svg.match(/width="([\d.]+)(?:px)?" height="([\d.]+)(?:px)?"/);
    const aspect = size ? Number(size[2]) / Number(size[1]) : 0.75;
    let chainCarbons = 0;
    for (let atom = 0; atom < molecule.getAllAtoms(); atom++) {
      if (molecule.getAtomicNo(atom) === 6 && !molecule.isAromaticAtom(atom)) chainCarbons++;
    }
    return {
      url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      aspect,
      formula: molecule.getMolecularFormula().formula,
      chainCarbons,
    };
  } catch {
    return null;
  }
}

type Molecule = InstanceType<Chemistry["Molecule"]>;

function skeletal(molecule: Molecule, ink: string): string {
  return (
    molecule
      .toSVG(400, 300, "molecule", {
        autoCrop: true,
        autoCropMargin: 12,
        // A structure from a name has the stereo the name gives it and no
        // more; "unknown chirality" written under butan-2-ol only confused.
        suppressChiralText: true,
        noStereoProblem: true,
      })
      // OpenChemLib draws bonds and carbon in black.
      .replaceAll("rgb(0,0,0)", ink)
  );
}

// ---- The two Lewis styles ----------------------------------------------------

/** An atom as drawn: where, what, and what sits round it. Positions in bond lengths, y down. */
export interface PlacedAtom {
  x: number;
  y: number;
  element: string;
  /** Hydrogens written into its label (condensed only; in a Lewis structure they're atoms of their own). */
  hydrogens: number;
  charge: number;
  lonePairs: number;
}
export interface PlacedBond {
  a: number;
  b: number;
  order: number;
}

// Valence electrons for the main-group elements school chemistry draws. An
// element not here gets no lone pairs drawn rather than a wrong number.
const VALENCE: Record<string, number> = {
  H: 1, Li: 1, Na: 1, K: 1, Be: 2, Mg: 2, Ca: 2, B: 3, Al: 3, C: 4, Si: 4,
  N: 5, P: 5, As: 5, O: 6, S: 6, Se: 6, F: 7, Cl: 7, Br: 7, I: 7,
};

/**
 * Lone pairs from the electron count: the atom's valence electrons, less its
 * charge, less one for each electron it shares in a bond (each bond order
 * counts once, a hydrogen in a label once). Water's oxygen: 6 − 2 = 4, two pairs.
 */
export function lonePairsOf(element: string, charge: number, bonded: number): number {
  const valence = VALENCE[element];
  if (valence === undefined) return 0;
  return Math.max(0, Math.floor((valence - charge - bonded) / 2));
}

/**
 * The atoms and bonds to draw. OpenChemLib lays out everything but the
 * hydrogens; in a Lewis structure those are placed here (placeHydrogens).
 */
export function structureOf(chemistry: Chemistry, smiles: string, style: Exclude<MoleculeStyle, "skeletal">): { atoms: PlacedAtom[]; bonds: PlacedBond[] } {
  const m = chemistry.Molecule.fromSmiles(smiles);
  m.inventCoordinates();
  m.ensureHelperArrays(chemistry.Molecule.cHelperRings);
  const bonds: PlacedBond[] = [];
  const bonded = new Array<number>(m.getAllAtoms()).fill(0);
  for (let b = 0; b < m.getAllBonds(); b++) {
    // Aromatic rings come back as alternating single and double bonds
    // (Kekulé), which is how a Lewis structure draws them.
    const bond = { a: m.getBondAtom(0, b), b: m.getBondAtom(1, b), order: m.getBondOrder(b) };
    bonds.push(bond);
    bonded[bond.a] += bond.order;
    bonded[bond.b] += bond.order;
  }
  const atoms: PlacedAtom[] = [];
  const hydrogensOf: number[] = [];
  for (let a = 0; a < m.getAllAtoms(); a++) {
    const element = m.getAtomLabel(a);
    const charge = m.getAtomCharge(a);
    // Hydrogens not drawn as atoms of their own (an [H] written in the
    // SMILES already is one, and is in the bonds above).
    const hydrogens = m.getImplicitHydrogens(a);
    hydrogensOf.push(hydrogens);
    atoms.push({
      x: m.getAtomX(a),
      y: m.getAtomY(a),
      element,
      hydrogens: style === "condensed" ? hydrogens : 0,
      charge,
      lonePairs: style === "lewis" ? lonePairsOf(element, charge, bonded[a] + hydrogens) : 0,
    });
  }
  for (let a = 0; a < m.getAtoms(); a++) if (!m.isRingAtom(a)) squareUp(atoms, bonds, a);
  if (style === "lewis") placeHydrogens(atoms, bonds, hydrogensOf);
  return { atoms, bonds };
}

/**
 * Turns the four branches of an atom bonded to four others (outside a ring)
 * into a cross, as a Lewis structure draws it. OpenChemLib lays them out as a
 * Y with one more squeezed in, two of them 60° apart: in 2,2-dimethylpropane
 * the hydrogens of those two methyl groups had nowhere to go and one sat half
 * a bond from the carbon next door. Each branch turns whole, around the atom,
 * so nothing in it bends; if turning would put two atoms closer than they
 * were, the layout is left as it was.
 */
export function squareUp(atoms: PlacedAtom[], bonds: PlacedBond[], centre: number): void {
  const next = (i: number) => bonds.filter((b) => b.a === i || b.b === i).map((b) => (b.a === i ? b.b : b.a));
  const arms = next(centre);
  if (arms.length !== 4) return;
  const c = atoms[centre];
  const angles = arms.map((j) => angleOf(c, atoms[j]));
  const order = arms.map((_, k) => k).sort((p, q) => turn(angles[p]) - turn(angles[q]));
  // Keep one branch where it is, the one that leaves the others moving least.
  let best: number[] | null = null;
  let leastMove = Infinity;
  for (let anchor = 0; anchor < 4; anchor++) {
    const base = angles[order[anchor]];
    const turns = order.map(() => 0);
    for (let k = 0; k < 4; k++) {
      const arm = order[(anchor + k) % 4];
      let delta = base + (k * Math.PI) / 2 - angles[arm];
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      turns[arm] = delta;
    }
    const move = Math.max(...turns.map(Math.abs));
    if (move < leastMove) [best, leastMove] = [turns, move];
  }
  if (!best || leastMove < 1e-3) return;
  const closest = () => {
    let d = Infinity;
    for (let i = 0; i < atoms.length; i++) for (let j = i + 1; j < atoms.length; j++) d = Math.min(d, Math.hypot(atoms[i].x - atoms[j].x, atoms[i].y - atoms[j].y));
    return d;
  };
  const before = closest();
  const was = atoms.map((a) => ({ x: a.x, y: a.y }));
  arms.forEach((arm, k) => {
    // The branch: everything reached from this arm without going back through the centre.
    const branch = new Set([arm]);
    const queue = [arm];
    while (queue.length) for (const j of next(queue.pop()!)) if (j !== centre && !branch.has(j)) branch.add(j), queue.push(j);
    const [cos, sin] = [Math.cos(best![k]), Math.sin(best![k])];
    for (const j of branch) {
      const [dx, dy] = [atoms[j].x - c.x, atoms[j].y - c.y];
      atoms[j] = { ...atoms[j], x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
    }
  });
  if (closest() < before - 1e-6) atoms.forEach((a, i) => Object.assign(a, was[i]));
}

// ---- Placing the hydrogens of a Lewis structure ------------------------------
//
// OpenChemLib's own hydrogens overlapped: added to a laid-out molecule they sat
// crowded at two thirds of a bond (water's two on top of the oxygen), and with
// the whole molecule laid out again around them, a branched carbon's H–C bonds
// crossed each other and ran into the next atom's label (propan-2-ol, aspirin).
// So each atom's hydrogens are spread evenly through the free space round it,
// as a textbook draws them (a CH₃ at the end of a chain becomes a cross), and
// any that still land too close to something are turned to the clearest spot.

const H_BOND = 0.9; // a little shorter than other bonds, as books draw them
// In bond lengths. At 0.55 the hydrogens of neighbouring methyl groups
// (2,2-dimethylpropane) and propan-2-ol's two "H"s still nearly touched:
// a label is about half a bond wide, so they need most of a bond between them.
const TOO_CLOSE = 0.75;

const angleOf = (from: { x: number; y: number }, to: { x: number; y: number }) => Math.atan2(to.y - from.y, to.x - from.x);
const turn = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

/** Adds `counts[i]` hydrogens round each atom i, as atoms and bonds of their own. */
export function placeHydrogens(atoms: PlacedAtom[], bonds: PlacedBond[], counts: number[]): void {
  const heavy = atoms.length;
  const hydrogens: { parent: number; index: number }[] = [];
  for (let i = 0; i < heavy; i++) {
    const count = counts[i];
    if (!count) continue;
    const parent = atoms[i];
    const others = bonds.filter((b) => b.a === i || b.b === i).map((b) => atoms[b.a === i ? b.b : b.a]);
    for (const angle of spreadAngles(others.map((o) => angleOf(parent, o)), count)) {
      hydrogens.push({ parent: i, index: atoms.length });
      bonds.push({ a: i, b: atoms.length, order: 1 });
      atoms.push({ x: parent.x + Math.cos(angle) * H_BOND, y: parent.y + Math.sin(angle) * H_BOND, element: "H", hydrogens: 0, charge: 0, lonePairs: 0 });
    }
  }
  // Rounds of tidying, in 7.5° steps: moving one hydrogen can free the spot
  // another wanted, and 15° steps left 2,2-dimethylbutane an H half a bond from a C–C bond.
  for (let round = 0; round < 3; round++) {
    for (const h of hydrogens) {
      if (clearance(atoms, bonds, h.index) >= TOO_CLOSE) continue;
      const parent = atoms[h.parent];
      let best = { x: atoms[h.index].x, y: atoms[h.index].y, score: clearance(atoms, bonds, h.index) };
      for (let step = 0; step < 48; step++) {
        const angle = (step * Math.PI) / 24;
        atoms[h.index] = { ...atoms[h.index], x: parent.x + Math.cos(angle) * H_BOND, y: parent.y + Math.sin(angle) * H_BOND };
        const score = clearance(atoms, bonds, h.index);
        if (score > best.score + 1e-6) best = { x: atoms[h.index].x, y: atoms[h.index].y, score };
      }
      atoms[h.index] = { ...atoms[h.index], x: best.x, y: best.y };
    }
  }
}

/**
 * Directions for `count` new bonds from an atom whose other bonds leave at
 * `taken`: spread evenly through the gaps between them, the biggest gaps
 * taking the most. On an atom with no other bonds: H–O–H in a line, NH₃ as
 * a T, CH₄ as a cross, as Lewis structures of them are drawn.
 */
export function spreadAngles(taken: number[], count: number): number[] {
  if (taken.length === 0) {
    const alone = [Math.PI, 0, Math.PI / 2, -Math.PI / 2];
    return count <= 4 ? alone.slice(0, count) : Array.from({ length: count }, (_, i) => (2 * Math.PI * i) / count);
  }
  const sorted = taken.map(turn).sort((a, b) => a - b);
  const gaps = sorted.map((start, i) => ({ start, size: i + 1 < sorted.length ? sorted[i + 1] - start : sorted[0] + 2 * Math.PI - start, n: 0 }));
  for (let k = 0; k < count; k++) {
    // Each one to the gap where it would have the most room.
    const gap = gaps.reduce((best, g) => (g.size / (g.n + 2) > best.size / (best.n + 2) ? g : best));
    gap.n++;
  }
  return gaps.flatMap((g) => Array.from({ length: g.n }, (_, j) => g.start + (g.size * (j + 1)) / (g.n + 1)));
}

/**
 * How much room atom `i` has: the distance to the nearest other atom, or to
 * the nearest bond it isn't part of, and none at all if its bond crosses
 * another. In bond lengths.
 */
export function clearance(atoms: PlacedAtom[], bonds: PlacedBond[], i: number): number {
  let room = Infinity;
  const p = atoms[i];
  for (let j = 0; j < atoms.length; j++) if (j !== i) room = Math.min(room, Math.hypot(atoms[j].x - p.x, atoms[j].y - p.y));
  const own = bonds.filter((b) => b.a === i || b.b === i);
  for (const b of bonds) {
    if (b.a === i || b.b === i) continue;
    room = Math.min(room, toSegment(p, atoms[b.a], atoms[b.b]));
    for (const o of own) {
      if (o.a === b.a || o.a === b.b || o.b === b.a || o.b === b.b) continue;
      if (crosses(atoms[o.a], atoms[o.b], atoms[b.a], atoms[b.b])) return 0;
    }
  }
  return room;
}

type Point = { x: number; y: number };

function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Whether segment ab crosses segment cd (touching at an end doesn't count). */
export function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = side(c, d, a);
  const d2 = side(c, d, b);
  const d3 = side(a, b, c);
  const d4 = side(a, b, d);
  return d1 * d2 < -1e-9 && d3 * d4 < -1e-9;
}

const ELEMENT_COLOURS: Record<string, string> = {
  O: "#d81b1b", N: "#1f4fd1", S: "#b58900", P: "#d9730d", F: "#178a3a", Cl: "#178a3a", Br: "#9c3d17", I: "#7b2fa5",
};

const HYDROGEN_FIRST = new Set(["O", "S", "Se", "F", "Cl", "Br", "I"]);

const BOND = 56; // pixels per bond length
const FONT = 20;
const FONT_FAMILY = "Helvetica, Arial, sans-serif";

interface Run {
  text: string;
  colour: string;
  sub?: boolean;
}

// A sans-serif's widths, near enough to centre an atom's letter over its
// place; the label itself is set by the browser.
function runWidth(run: Run): number {
  let w = 0;
  for (const ch of run.text) w += /[A-Z]/.test(ch) ? 0.68 : /[a-z]/.test(ch) ? 0.5 : 0.56;
  return w * FONT * (run.sub ? 0.7 : 1);
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

// Where a line from (cx, cy) going along (dx, dy), a unit vector, leaves the box around it.
function exitDistance(cx: number, cy: number, dx: number, dy: number, box: Box): number {
  const tx = dx > 1e-9 ? (box.x1 - cx) / dx : dx < -1e-9 ? (box.x0 - cx) / dx : Infinity;
  const ty = dy > 1e-9 ? (box.y1 - cy) / dy : dy < -1e-9 ? (box.y0 - cy) / dy : Infinity;
  return Math.max(0, Math.min(tx, ty));
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (v: number) => Math.round(v * 10) / 10;

function groups({ atoms, bonds }: { atoms: PlacedAtom[]; bonds: PlacedBond[] }, ink: string, style: Exclude<MoleculeStyle, "skeletal">, pairs: PairMark): string {
  const at = atoms.map((a) => ({ ...a, X: a.x * BOND, Y: a.y * BOND }));
  const neighbours = at.map(() => [] as number[]);
  for (const b of bonds) {
    neighbours[b.a].push(b.b);
    neighbours[b.b].push(b.a);
  }
  const pad = FONT * 0.12;
  const parts: string[] = [];
  const bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const grow = (x0: number, y0: number, x1: number, y1: number) => {
    bounds.x0 = Math.min(bounds.x0, x0);
    bounds.y0 = Math.min(bounds.y0, y0);
    bounds.x1 = Math.max(bounds.x1, x1);
    bounds.y1 = Math.max(bounds.y1, y1);
  };

  // Labels: the element's letter centred on the atom, its hydrogens after it,
  // or before it (H₃C, HO) when its bonds leave to the right, so they don't
  // run into the bond. On its own, an oxygen-family atom or a halogen is
  // written hydrogen first, as its formula is: H₂O, H₂S, HCl (it came out
  // as "OH₂"). NH₃ and CH₄ are written the other way round, so they keep it.
  const boxes: Box[] = at.map((a, i) => {
    const colour = ELEMENT_COLOURS[a.element] ?? ink;
    const element: Run = { text: a.element, colour };
    const h: Run[] = a.hydrogens ? [{ text: "H", colour: ink }, ...(a.hydrogens > 1 ? [{ text: String(a.hydrogens), colour: ink, sub: true }] : [])] : [];
    const alone = neighbours[i].length === 0 && HYDROGEN_FIRST.has(a.element);
    const rightward = alone || neighbours[i].reduce((sum, j) => sum + (at[j].X - a.X), 0) > BOND * 0.3;
    const runs = h.length && rightward ? [...h, element] : [element, ...h];
    const before = h.length && rightward ? h.reduce((w, r) => w + runWidth(r), 0) : 0;
    const total = runs.reduce((w, r) => w + runWidth(r), 0);
    const start = a.X - runWidth(element) / 2 - before;
    const baseline = a.Y + FONT * 0.36;
    let shift = 0;
    const spans = runs.map((r) => {
      const target = r.sub ? FONT * 0.22 : 0;
      const dy = target - shift;
      shift = target;
      return `<tspan fill="${r.colour}"${r.sub ? ' font-size="70%"' : ""}${dy ? ` dy="${n(dy)}"` : ""}>${escape(r.text)}</tspan>`;
    });
    parts.push(`<text x="${n(start)}" y="${n(baseline)}">${spans.join("")}</text>`);
    const box = { x0: start - pad, y0: a.Y - FONT * 0.42 - pad, x1: start + total + pad, y1: a.Y + FONT * 0.42 + pad };
    grow(box.x0, box.y0, box.x1, box.y1);
    return box;
  });

  // Charges, at the top right of the atom where that corner is free, else in
  // the nearest free corner. Fixed at the top right, the nitro group's O⁻ had
  // its bond to N running straight through the minus sign.
  const chargeAt = at.map((a, i) => {
    if (!a.charge) return null;
    const bondsAt = neighbours[i].map((j) => Math.atan2(at[j].Y - a.Y, at[j].X - a.X));
    const angle = chargeDirection(bondsAt);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    // Further out on an atom with lone pairs: the pairs on either side of the
    // corner (nitromethane's O⁻) sat right against the minus sign.
    const reach = exitDistance(a.X, a.Y, dx, dy, boxes[i]) + FONT * (a.lonePairs ? 0.55 : 0.3);
    const cx = a.X + dx * reach;
    const cy = a.Y + dy * reach;
    const sign = a.charge > 0 ? "+" : "−";
    const text = Math.abs(a.charge) > 1 ? `${Math.abs(a.charge)}${sign}` : sign;
    parts.push(`<text x="${n(cx)}" y="${n(cy + FONT * 0.27)}" font-size="${n(FONT * 0.75)}" text-anchor="middle" fill="${ink}">${text}</text>`);
    grow(cx - FONT * 0.5, cy - FONT * 0.5, cx + FONT * 0.5, cy + FONT * 0.5);
    return angle;
  });

  // Bonds, from the edge of one label to the edge of the other. A double or
  // triple bond is two or three lines side by side.
  const lines: string[] = [];
  for (const b of bonds) {
    const A = at[b.a];
    const B = at[b.b];
    const length = Math.hypot(B.X - A.X, B.Y - A.Y);
    if (length < 1) continue;
    const dx = (B.X - A.X) / length;
    const dy = (B.Y - A.Y) / length;
    const from = exitDistance(A.X, A.Y, dx, dy, boxes[b.a]);
    const to = length - exitDistance(B.X, B.Y, -dx, -dy, boxes[b.b]);
    if (to - from < 4) continue;
    const gap = 5;
    const offsets = b.order >= 3 ? [-gap, 0, gap] : b.order === 2 ? [-gap / 2, gap / 2] : [0];
    for (const o of offsets) {
      const ox = -dy * o;
      const oy = dx * o;
      lines.push(`<line x1="${n(A.X + dx * from + ox)}" y1="${n(A.Y + dy * from + oy)}" x2="${n(A.X + dx * to + ox)}" y2="${n(A.Y + dy * to + oy)}"/>`);
    }
  }

  // Lone pairs, in the free space round the atom: up, down, left and right
  // first, the way Lewis structures are drawn, then the diagonals.
  const marks: string[] = [];
  at.forEach((a, i) => {
    if (!a.lonePairs) return;
    const taken = neighbours[i].map((j) => Math.atan2(at[j].Y - a.Y, at[j].X - a.X));
    // A lone pair put where the charge is hid it.
    const charge = chargeAt[i];
    if (charge !== null) taken.push(charge);
    for (const angle of pairDirections(taken, a.lonePairs)) {
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const reach = exitDistance(a.X, a.Y, dx, dy, boxes[i]) + FONT * 0.18;
      const px = a.X + dx * reach;
      const py = a.Y + dy * reach;
      const colour = ELEMENT_COLOURS[a.element] ?? ink;
      if (pairs === "dots") {
        const s = FONT * 0.2;
        for (const side of [-1, 1]) marks.push(`<circle cx="${n(px - dy * s * side)}" cy="${n(py + dx * s * side)}" r="${n(FONT * 0.08)}" fill="${colour}"/>`);
      } else {
        const s = FONT * 0.3;
        marks.push(`<line x1="${n(px - dy * s)}" y1="${n(py + dx * s)}" x2="${n(px + dy * s)}" y2="${n(py - dx * s)}" stroke="${colour}" stroke-width="${n(FONT * 0.09)}" stroke-linecap="round"/>`);
      }
      grow(px - FONT * 0.4, py - FONT * 0.4, px + FONT * 0.4, py + FONT * 0.4);
    }
  });

  const margin = 6;
  const x0 = bounds.x0 - margin;
  const y0 = bounds.y0 - margin;
  const width = bounds.x1 - bounds.x0 + 2 * margin;
  const height = bounds.y1 - bounds.y0 + 2 * margin;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="${n(x0)} ${n(y0)} ${n(width)} ${n(height)}" data-style="${style}">`,
    `<g stroke="${ink}" stroke-width="2" stroke-linecap="round">${lines.join("")}</g>`,
    `<g font-family="${FONT_FAMILY}" font-size="${FONT}">${parts.join("")}</g>`,
    marks.join(""),
    "</svg>",
  ].join("");
}

const apart = (a: number, b: number) => {
  const d = Math.abs(a - b) % (2 * Math.PI);
  return Math.min(d, 2 * Math.PI - d);
};

/** Where an atom's charge goes (radians, y down): the first free corner, top right first, as books put it. */
export function chargeDirection(bondAngles: number[]): number {
  const corners = [-45, 45, -135, 135, -90, 0, 90, 180].map((d) => (d * Math.PI) / 180);
  const free = (c: number) => bondAngles.every((b) => apart(c, b) >= (50 * Math.PI) / 180);
  return corners.find(free) ?? corners.reduce((best, c) => (Math.min(...bondAngles.map((b) => apart(c, b))) > Math.min(...bondAngles.map((b) => apart(best, b))) ? c : best));
}

/**
 * Where an atom's lone pairs go, as angles (radians, y down): the directions
 * furthest from its bonds, at least a right angle apart.
 *
 * Up, down, left and right are preferred over the diagonals unless they are
 * clearly more crowded, as Lewis structures are drawn. Ranking by free space
 * alone put the nitro group's O⁻ pairs on three diagonals, which with bars
 * (German) read as brackets round the O instead of |O|.
 */
export function pairDirections(bondAngles: number[], count: number): number[] {
  const candidates = [0, 90, 180, 270, 45, 135, 225, 315].map((d) => (d * Math.PI) / 180);
  const room = (c: number) => (bondAngles.length ? Math.min(...bondAngles.map((b) => apart(c, b))) : Math.PI);
  const AXIS_BONUS = Math.PI / 6;
  // Closer than this to a bond, a pair would sit on the line.
  const CROWDED = (35 * Math.PI) / 180;
  const score = (c: number, i: number) => (room(c) < CROWDED ? -1 : room(c) + (i < 4 ? AXIS_BONUS : 0));
  // Stable sort: among equal scores, the axes (listed first) stay first.
  const ranked = candidates
    .map((c, i) => ({ c, s: score(c, i) }))
    .sort((p, q) => (Math.abs(q.s - p.s) < 1e-6 ? 0 : q.s - p.s))
    .map((r) => r.c);
  for (const spacing of [Math.PI / 2 - 1e-6, Math.PI / 4 - 1e-6]) {
    const chosen: number[] = [];
    for (const c of ranked) {
      if (chosen.length === count) break;
      if (chosen.every((p) => apart(p, c) >= spacing)) chosen.push(c);
    }
    if (chosen.length === count) return chosen;
  }
  return ranked.slice(0, count);
}

/** "C3H8O" in pieces, so the numbers can be set as subscripts. */
export function formulaParts(formula: string): { text: string; sub: boolean }[] {
  return [...formula.matchAll(/(\d+)|(\D+)/g)].map((m) => ({ text: m[0], sub: !!m[1] }));
}

/**
 * Whether the name left the positions of its groups to OPSIN. A name with no
 * locants is read with the groups where OPSIN puts them by default, which is
 * not always what was meant: OPSIN reads "ethanediol" as ethane-1,1-diol,
 * where a student means ethane-1,2-diol, and "butanol" could be either
 * butan-1-ol or butan-2-ol. So with no numbers in the name, and either a
 * di-/tri-/tetra- or a chain long enough for a group to sit in more than one
 * place, the student is asked to check the drawing. Not for a common name
 * found on PubChem: that names one exact molecule.
 */
export function positionsGuessed(name: string, lookup: Pick<MoleculeLookup, "source">, chainCarbons: number): boolean {
  if (lookup.source !== "opsin" || /\d/.test(name)) return false;
  return /(?:di|tri|tetra)[a-zäöü]/i.test(name) || chainCarbons >= 4;
}
