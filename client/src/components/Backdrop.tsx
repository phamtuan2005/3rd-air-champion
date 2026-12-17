import {
  Atom,
  Calculator,
  Cog,
  Dna,
  DraftingCompass,
  FlaskConical,
  FlaskRound,
  Infinity as InfinityIcon,
  Magnet,
  Microscope,
  Orbit,
  Pi,
  Radical,
  Ruler,
  Sigma,
  TestTube,
  TestTubes,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { ICON_STROKE } from "../icons";

type Shape = LucideIcon | string;

// 25 shapes, so the lattice below repeats every 5 rows (5 × 5 = 25). The
// order mixes the subjects, so no two neighbours come from the same one.
const SHAPES: Shape[] = [
  FlaskConical, Pi, Atom, DraftingCompass, "∫",
  Dna, "E=mc²", Sigma, Cog, TestTube,
  "f(x)", Orbit, Ruler, FlaskRound, InfinityIcon,
  Magnet, "x²", Microscope, Calculator, "Δ",
  Zap, Radical, TestTubes, "F=ma", "dy/dx",
];

// Must match --cell-rows in styles.css: the lattice slides down exactly this
// many rows per loop, and a column repeats every PERIOD_ROWS rows, so the
// loop restarts without a jump.
const PERIOD_ROWS = 5;
const COLUMNS = 14;
const ROWS = 28;
const SIZE = 26;

// Row steps 5 and column steps 2 through the 25 shapes: the row step makes a
// column repeat every PERIOD_ROWS rows (so the loop is seamless), and the
// column step, sharing no factor with 25, keeps side-by-side columns different.
function shapeAt(column: number, row: number) {
  return SHAPES[(row * PERIOD_ROWS + column * 2) % SHAPES.length];
}

function Cell({ shape }: { shape: Shape }) {
  if (typeof shape === "string") {
    return <span className="drift-glyph" style={{ fontSize: SIZE * 0.8 }}>{shape}</span>;
  }
  const Icon = shape;
  return <Icon size={SIZE} strokeWidth={ICON_STROKE} />;
}

function Lattice({ offset }: { offset: number }) {
  return (
    <div className="drift-field">
      <div className="drift-lattice">
        {Array.from({ length: COLUMNS }, (_, c) => (
          <div key={c} className="drift-column">
            {Array.from({ length: ROWS }, (_, r) => (
              <span key={r} className="drift-cell">
                <Cell shape={shapeAt(c + offset, r)} />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Science and maths shapes gliding down the empty sides of a wide screen,
 * faint grey on a regular tilted grid that moves as one. The first version had
 * each shape falling and spinning on its own in the subject colours, which
 * read as chaotic. The second slid the grid down at 32s a loop, which pulled
 * the eye off the page, so it was held still; still, the sides looked dead.
 * Now it slides again at half that speed (styles.css), and holds still for
 * anyone whose system asks for reduced motion.
 *
 * Pure decoration: hidden from screen readers, never takes a click, and only
 * shown where the page leaves a real gutter (see .backdrop in styles.css).
 */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden>
      <div className="backdrop-side left">
        <Lattice offset={0} />
      </div>
      <div className="backdrop-side right">
        <Lattice offset={7} />
      </div>
    </div>
  );
}
