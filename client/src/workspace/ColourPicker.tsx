import { INK_COLOURS, isNamedInk, type InkColour } from "@tilearn/shared";
import { Check, ChevronDown, Palette, Pipette } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "../i18n";
import { ICON_STROKE } from "../icons";
import { PAGE_INK, hexToHsv, hsvToHex, pageInk, readHex, wheelPoint, type Hsv } from "./colour";
import { dropFromScreen, hasEyeDropper, pickFromDocument } from "./eyedropper";

interface Props {
  /** Undefined where there is no one colour to show, as for a lasso of mixed marks. */
  value?: InkColour;
  onChange: (colour: InkColour) => void;
  /** Board colours follow the theme; page colours are the page's ink, always on white. */
  surface?: "page" | "board";
}

const GAP = 6;
const MARGIN = 8;

/**
 * One button showing the colour, opening a list of the named colours going
 * DOWN, then a colour wheel and a hex box for any other colour.
 *
 * This replaced a row of round swatches, one per colour. Going from six
 * colours to twelve made that row twice as long in every toolbar it sat in,
 * and a hex box and a wheel had nowhere to go in a row at all.
 *
 * The list is drawn into <body>, not inside the button's parent: the toolbars
 * it sits in clip their overflow, and the lasso bar has a transform that would
 * pin a fixed-position child to the bar instead of the screen.
 */
export function ColourPicker({ value, onChange, surface = "page" }: Props) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);

  const name = (c: InkColour) => (isNamedInk(c) ? t.workspace.colours[c] : c.toUpperCase());
  const dot = (c: InkColour): CSSProperties =>
    ({ "--swatch": surface === "board" && isNamedInk(c) ? `var(--ink-${c})` : pageInk(c) }) as CSSProperties;

  // Below the button, or above it when there is no room below; never off the
  // side of the screen. Measured after it is drawn, as its height depends on
  // the language and on whether the hex hint is showing.
  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const button = trigger.current?.getBoundingClientRect();
      const box = pop.current;
      if (!button || !box) return;
      const { offsetWidth: w, offsetHeight: h } = box;
      let top = button.bottom + GAP;
      if (top + h > window.innerHeight - MARGIN) top = Math.max(MARGIN, button.top - GAP - h);
      const left = Math.min(Math.max(MARGIN, button.left), window.innerWidth - w - MARGIN);
      setPlace((p) => (p && p.left === left && p.top === top ? p : { left, top }));
    };
    position();
    // Capture, so scrolling the pages (not just the window) moves it too.
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    const observer = new ResizeObserver(position);
    if (pop.current) observer.observe(pop.current);
    return () => {
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
      observer.disconnect();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!pop.current?.contains(target) && !trigger.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function close() {
    setOpen(false);
    setPlace(null);
    trigger.current?.focus();
  }

  function choose(c: InkColour) {
    onChange(c);
    close();
  }

  // The exact colour of something on the document, used straight away: the
  // student pointed at the colour they want, so there is nothing to adjust.
  // Without a built-in eyedropper the list steps aside while they click.
  const [sampling, setSampling] = useState(false);
  async function pickFromPage() {
    let colour;
    if (hasEyeDropper()) colour = await dropFromScreen();
    else {
      setSampling(true);
      colour = await pickFromDocument();
      setSampling(false);
    }
    if (colour) choose(colour);
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`colour-trigger${open ? " open" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={value ? `${t.workspace.colour}: ${name(value)}` : t.workspace.colour}
        title={value ? `${t.workspace.colour}: ${name(value)}` : t.workspace.colour}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {value ? <span className="swatch-dot" style={dot(value)} /> : <Palette size={16} strokeWidth={ICON_STROKE} aria-hidden />}
        <ChevronDown size={14} strokeWidth={2} aria-hidden />
      </button>
      {open &&
        createPortal(
          <div
            ref={pop}
            className="colour-popover"
            role="dialog"
            aria-label={t.workspace.colour}
            // Hidden for the one frame before it has been measured and placed,
            // or it flashes in the corner of the screen.
            style={place && !sampling ? { left: place.left, top: place.top } : { ...place, visibility: "hidden" }}
            // React passes events up through a portal to the component that
            // drew it. Without this a click here would also reach the page
            // underneath: drawing a stroke, dropping a lasso selection, or
            // deselecting the board box being coloured.
            onPointerDown={stop}
            onPointerMove={stop}
            onPointerUp={stop}
            onMouseDown={stop}
            onClick={stop}
            onKeyDown={(e) => {
              e.stopPropagation(); // Escape here is for the list, not the text box or full screen behind it
              if (e.key === "Escape") close();
            }}
          >
            <div className="colour-list" role="radiogroup" aria-label={t.workspace.colour}>
              {INK_COLOURS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={value === c} className="colour-option" onClick={() => choose(c)}>
                  <span className="swatch-dot" style={dot(c)} />
                  <span>{t.workspace.colours[c]}</span>
                  {value === c && <Check size={16} strokeWidth={ICON_STROKE} aria-hidden />}
                </button>
              ))}
            </div>
            <CustomColour start={value ? pageInk(value) : PAGE_INK.ink} onUse={choose} onPickFromPage={pickFromPage} />
          </div>,
          document.body,
        )}
      {sampling &&
        createPortal(
          <div className="colour-sampling-hint" role="status">
            <Pipette size={16} strokeWidth={ICON_STROKE} aria-hidden />
            {t.workspace.pickHint}
          </div>,
          document.body,
        )}
    </>
  );
}

const stop = (event: SyntheticEvent) => event.stopPropagation();

/**
 * The wheel, the brightness slider and the hex box. All three edit one draft,
 * and nothing changes on the page until "Use this colour": a colour applied on
 * every pixel of a drag would put dozens of steps in Undo for one choice.
 */
function CustomColour({ start, onUse, onPickFromPage }: { start: string; onUse: (colour: InkColour) => void; onPickFromPage: () => void }) {
  const { t } = useLanguage();
  const [draft, setDraft] = useState<Hsv>(() => hexToHsv(readHex(start) ?? "#1d1d1b"));
  const [typed, setTyped] = useState(() => hsvToHex(draft).toUpperCase());
  const wheel = useRef<HTMLDivElement>(null);

  const hex = hsvToHex(draft);
  const typedHex = readHex(typed);
  const typedWrong = typed.trim() !== "" && !typedHex;

  function edit(next: Hsv) {
    setDraft(next);
    setTyped(hsvToHex(next).toUpperCase());
  }

  function pick(event: ReactPointerEvent<HTMLDivElement>) {
    const box = wheel.current!.getBoundingClientRect();
    const r = box.width / 2;
    const { h, s } = wheelPoint((event.clientX - box.left - r) / r, (event.clientY - box.top - r) / r);
    // Picking a hue on a wheel dimmed to black would show nothing changing:
    // bring the brightness back up so the student sees what they picked.
    edit({ h, s, v: draft.v < 0.15 ? 1 : draft.v });
  }

  const rad = (draft.h * Math.PI) / 180;
  const marker = { left: `${50 + 50 * draft.s * Math.sin(rad)}%`, top: `${50 - 50 * draft.s * Math.cos(rad)}%` };

  return (
    <div className="colour-custom">
      <span className="colour-heading">{t.workspace.customColour}</span>
      <button type="button" className="button small-button colour-use" onClick={onPickFromPage}>
        <Pipette size={16} strokeWidth={ICON_STROKE} aria-hidden />
        {t.workspace.pickFromPage}
      </button>
      {/* Pointer only: the slider and the hex box below are the way in by keyboard. */}
      <div
        ref={wheel}
        className="colour-wheel"
        title={t.workspace.colourWheel}
        aria-hidden
        style={{ "--dim": 1 - draft.v } as CSSProperties}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e);
        }}
      >
        <span className="colour-wheel-marker" style={{ ...marker, background: hex }} />
      </div>
      <label className="colour-field">
        <span>{t.workspace.brightness}</span>
        <input
          type="range"
          className="colour-brightness"
          min={0}
          max={100}
          value={Math.round(draft.v * 100)}
          style={{ "--bright": hsvToHex({ ...draft, v: 1 }) } as CSSProperties}
          onChange={(e) => edit({ ...draft, v: Number(e.target.value) / 100 })}
        />
      </label>
      <label className="colour-field">
        <span>{t.workspace.hexCode}</span>
        <input
          type="text"
          className="colour-hex"
          value={typed}
          maxLength={7}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={typedWrong}
          aria-describedby={typedWrong ? "colour-hex-hint" : undefined}
          onChange={(e) => {
            setTyped(e.target.value);
            const valid = readHex(e.target.value);
            if (valid) setDraft(hexToHsv(valid));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && typedHex) onUse(typedHex);
          }}
        />
      </label>
      {typedWrong && (
        <span id="colour-hex-hint" className="colour-hint">
          {t.workspace.hexHint}
        </span>
      )}
      <button type="button" className="button small-button colour-use" disabled={typedWrong} onClick={() => onUse(typedHex ?? hex)}>
        <span className="swatch-dot" style={{ "--swatch": typedHex ?? hex } as CSSProperties} />
        {t.workspace.useColour}
      </button>
    </div>
  );
}
