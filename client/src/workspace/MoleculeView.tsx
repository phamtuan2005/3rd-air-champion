import { MOLECULE_STYLES, type InkColour, type MoleculeLookup, type PageMolecule } from "@tilearn/shared";
import { Move, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { api } from "../api";
import { useLanguage } from "../i18n";
import { ICON_STROKE } from "../icons";
import { pageInk } from "./colour";
import { dragOnPage } from "./InkLayer";
import { drawMolecule, formulaParts, loadChemistry, positionsGuessed, type Drawing, type MoleculeStyle, type PairMark } from "./molecule";

// Small, medium and large, as fractions of the page width.
export const MOLECULE_SIZES = { small: 0.2, medium: 0.3, large: 0.45 } as const;

export function newMolecule(id: string, page: number, x: number, y: number, colour: InkColour): PageMolecule {
  // Never starting off the right of the page.
  const width = Math.max(0.12, Math.min(MOLECULE_SIZES.medium, 0.97 - x));
  return { id, kind: "molecule", page, colour, x, y, width, name: "", smiles: "", style: "skeletal" };
}

/** Whether there is anything to keep: one put away before a name was drawn was a mis-tap. */
export const moleculeIsEmpty = (molecule: PageMolecule) => !molecule.smiles;

interface Props {
  molecule: PageMolecule;
  aspect: number;
  picked: boolean;
  open: boolean;
  canOpen: boolean;
  grabbable: boolean;
  onMoveTo: (x: number, y: number, gesture: string) => void;
  onOpen: () => void;
  onClose: () => void;
  onChange: (change: Partial<PageMolecule>, gesture: string) => void;
  onDelete: () => void;
}

/**
 * A molecule on the page: its skeletal formula, with the name and molecular
 * formula under it. Open, a bar beneath it takes the name. The name and the
 * structure are only ever saved together, after a lookup, so what is written
 * under a molecule is always the name it was drawn from.
 */
export function MoleculeView({ molecule, aspect, picked, open, canOpen, grabbable, onMoveTo, onOpen, onClose, onChange, onDelete }: Props) {
  const { t } = useLanguage();
  const holder = useRef<HTMLDivElement>(null);
  const drawing = useDrawing(molecule.smiles, molecule.colour, molecule.style ?? "skeletal");

  // Closed, it moves with a press and drag of the select tool, and opens on
  // a tap. It used to move only with the hand tool, which nobody thought of.
  const draggable = grabbable || (canOpen && !open);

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

  return (
    <div
      ref={holder}
      data-annotation={molecule.id}
      className={`page-molecule${open ? " open" : ""}${picked ? " picked" : ""}${canOpen ? " can-open" : ""}${draggable ? " grabbable" : ""}`}
      style={{ left: `${molecule.x * 100}%`, top: `${(molecule.y / aspect) * 100}%`, width: `${molecule.width * 100}%` }}
      onPointerDown={
        draggable
          ? (e) => dragOnPage(e, holder.current!, molecule, aspect, onMoveTo, grabbable ? undefined : onOpen)
          : undefined
      }
    >
      <div className="page-molecule-body">
        <MoleculePicture molecule={molecule} drawing={drawing} />
        {(canOpen || open) && drawing.status === "drawn" && (
          <div
            className="page-molecule-resize"
            role="separator"
            aria-label={t.workspace.molecule.resize}
            title={t.workspace.molecule.resize}
            onPointerDown={(e) => resizeFromCorner(e, holder.current!, molecule, onChange)}
          />
        )}
      </div>
      {open && (
        <>
          {/* Open, the editor is in the way of a drag, so it gets the
              table's move handle. */}
          <button
            type="button"
            className="page-table-move"
            aria-label={t.workspace.molecule.move}
            title={t.workspace.molecule.move}
            onPointerDown={(e) => dragOnPage(e, holder.current!, molecule, aspect, onMoveTo)}
          >
            <Move size={14} strokeWidth={2} aria-hidden />
          </button>
          <MoleculeEditor molecule={molecule} aspect={aspect} onChange={onChange} onClose={onClose} onDelete={onDelete} />
        </>
      )}
    </div>
  );
}

// The smallest a molecule gets: past this its labels can't be read.
const MIN_WIDTH = 0.08;

/**
 * Resizing by the bottom-right corner. The molecule keeps its shape, so it
 * grows with whichever way the pointer has gone further, across or down,
 * the way a picture is resized in any editor. One drag is one undo step.
 */
function resizeFromCorner(
  event: ReactPointerEvent<HTMLElement>,
  element: HTMLElement,
  molecule: PageMolecule,
  onChange: (change: Partial<PageMolecule>, gesture: string) => void,
) {
  if (event.button !== 0) return;
  event.preventDefault();
  // Or the press would also start dragging the molecule, or the page.
  event.stopPropagation();
  const handle = event.currentTarget;
  handle.setPointerCapture(event.pointerId);
  const page = element.parentElement!.getBoundingClientRect();
  // The drawing and its caption only: the open editor is inside the molecule too.
  const start = handle.parentElement!.getBoundingClientRect();
  const from = { x: event.clientX, y: event.clientY };
  const gesture = `molecule-resize-${molecule.id}-${Date.now()}`;
  const most = Math.max(MIN_WIDTH, Math.min(2, 1 - molecule.x));
  const move = (e: PointerEvent) => {
    const scale = Math.max((start.width + e.clientX - from.x) / start.width, (start.height + e.clientY - from.y) / start.height);
    const width = Math.round(Math.min(most, Math.max(MIN_WIDTH, (start.width * scale) / page.width)) * 10_000) / 10_000;
    onChange({ width }, gesture);
  };
  const up = () => {
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", up);
    handle.removeEventListener("pointercancel", up);
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", up);
  handle.addEventListener("pointercancel", up);
}

type DrawingState = { status: "none" } | { status: "loading" } | { status: "failed" } | { status: "drawn"; drawing: Drawing };

function useDrawing(smiles: string, colour: InkColour, style: MoleculeStyle): DrawingState {
  const { language } = useLanguage();
  // Lone pairs as each student's textbook draws them: dots in English, bars in German.
  const pairs: PairMark = language === "de" ? "bars" : "dots";
  const [state, setState] = useState<DrawingState>({ status: smiles ? "loading" : "none" });
  useEffect(() => {
    if (!smiles) {
      setState({ status: "none" });
      return;
    }
    let live = true;
    loadChemistry().then(
      (chemistry) => {
        const drawing = drawMolecule(chemistry, smiles, pageInk(colour), style, pairs);
        if (live) setState(drawing ? { status: "drawn", drawing } : { status: "failed" });
      },
      () => live && setState({ status: "failed" }),
    );
    return () => {
      live = false;
    };
  }, [smiles, colour, style, pairs]);
  return state;
}

function MoleculePicture({ molecule, drawing }: { molecule: PageMolecule; drawing: DrawingState }) {
  const { t } = useLanguage();
  const m = t.workspace.molecule;
  if (drawing.status === "none") return <p className="page-molecule-empty">{m.empty}</p>;
  if (drawing.status === "loading") return <p className="page-molecule-empty">{t.loading}</p>;
  if (drawing.status === "failed") return <p className="page-molecule-empty">{m.loadFailed}</p>;
  const { url, aspect, formula } = drawing.drawing;
  return (
    <figure className="page-molecule-figure">
      {/* An image, not markup: see drawMolecule. */}
      <img src={url} alt={molecule.name} draggable={false} style={{ aspectRatio: `1 / ${aspect}` }} />
      <figcaption style={{ color: pageInk(molecule.colour) }}>
        <span className="page-molecule-name">{molecule.name}</span>
        <span className="page-molecule-formula">
          {formulaParts(formula).map((part, i) => (part.sub ? <sub key={i}>{part.text}</sub> : <span key={i}>{part.text}</span>))}
        </span>
      </figcaption>
    </figure>
  );
}

function MoleculeEditor({
  molecule,
  aspect,
  onChange,
  onClose,
  onDelete,
}: {
  molecule: PageMolecule;
  aspect: number;
  onChange: (change: Partial<PageMolecule>, gesture: string) => void;
  onClose: () => void;
  onDelete: () => void;
}) {
  const { t } = useLanguage();
  const m = t.workspace.molecule;
  const input = useRef<HTMLInputElement>(null);
  // What is typed stays here until it has been looked up: saving the name on
  // every keystroke would leave a new name under the old structure.
  const [name, setName] = useState(molecule.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<{ name: string; lookup: MoleculeLookup } | null>(null);
  // Only for counting its carbons (positionsGuessed), so the cheapest style.
  const drawing = useDrawing(found?.lookup.smiles ?? "", "ink", "skeletal");

  // A fresh molecule opens ready to type into.
  useEffect(() => {
    if (!molecule.name) input.current?.focus();
    // Only when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function look() {
    const asked = name.trim();
    if (!asked || busy) return;
    setBusy(true);
    setError(null);
    try {
      const lookup = await api.molecule(asked);
      setFound({ name: asked, lookup });
      onChange({ name: asked, smiles: lookup.smiles }, `molecule-${molecule.id}-${Date.now()}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const guessed =
    found && found.name === molecule.name && drawing.status === "drawn" && positionsGuessed(found.name, found.lookup, drawing.drawing.chainCarbons);
  const sizes = Object.entries(MOLECULE_SIZES) as [keyof typeof MOLECULE_SIZES, number][];

  return (
    <div
      className={`page-text-editor page-molecule-editor${molecule.x + molecule.width > 0.75 && molecule.x > 0.3 ? " to-left" : ""}${molecule.y / aspect > 0.6 ? " above" : ""}`}
      role="group"
      aria-label={t.workspace.tool.molecule}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="molecule-name-row">
        <input
          ref={input}
          type="text"
          className="molecule-name"
          value={name}
          placeholder={m.placeholder}
          aria-label={m.label}
          aria-invalid={!!error}
          spellCheck={false}
          autoComplete="off"
          maxLength={300}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") void look();
          }}
        />
        <button type="button" className="button small-button" onClick={() => void look()} disabled={busy || !name.trim()}>
          {busy ? m.lookingUp : m.draw}
        </button>
      </div>
      {error && <p className="molecule-problem">{error}</p>}
      {found?.lookup.readAs && found.name === molecule.name && (
        <p className="molecule-note">{found.lookup.source === "pubchem" ? m.commonName(found.lookup.readAs) : m.readAs(found.lookup.readAs)}</p>
      )}
      {guessed && <p className="molecule-note molecule-check">{m.positionsGuessed}</p>}
      <p className="graph-help">{m.help}</p>

      <div className="segmented molecule-styles" role="group" aria-label={m.styleLabel}>
        {MOLECULE_STYLES.map((style) => {
          const current = (molecule.style ?? "skeletal") === style;
          return (
            <button
              key={style}
              type="button"
              className={current ? "active" : ""}
              aria-pressed={current}
              title={m.styleHints[style]}
              onClick={() => onChange({ style }, `molecule-style-${molecule.id}-${Date.now()}`)}
            >
              {m.styles[style]}
            </button>
          );
        })}
      </div>

      <div className="page-text-actions">
        <div className="segmented" role="group" aria-label={t.math.size}>
          {sizes.map(([size, width]) => (
            <button
              key={size}
              type="button"
              className={Math.abs(molecule.width - width) < 0.001 ? "active" : ""}
              aria-pressed={Math.abs(molecule.width - width) < 0.001}
              onClick={() => onChange({ width }, `molecule-size-${molecule.id}-${Date.now()}`)}
            >
              {t.math.sizes[size]}
            </button>
          ))}
        </div>
        <button type="button" className="icon-button" onClick={onDelete} aria-label={m.delete} title={m.delete}>
          <Trash2 size={16} strokeWidth={ICON_STROKE} aria-hidden />
        </button>
        <button type="button" className="button small-button" onClick={onClose}>
          {t.math.done}
        </button>
      </div>
    </div>
  );
}
