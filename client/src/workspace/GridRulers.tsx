import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useLanguage } from "../i18n";
import { GRID_STEP } from "./geometry";

// How wide the strips are, in screen pixels, and how long a tick is in them.
const STRIP = 18;
const TICK = 7;
const MAJOR_TICK = 14;

// Below this many pixels between ticks, only every fourth one is numbered, or
// the numbers would run into each other.
const ROOM_FOR_EVERY_NUMBER = 34;

interface Tick {
  at: number;
  major: boolean;
  /** Centimetres from the page's edge, where this tick is numbered. */
  cm?: number;
}

interface Ticks {
  across: Tick[];
  down: Tick[];
  width: number;
  height: number;
}

const NONE: Ticks = { across: [], down: [], width: 0, height: 0 };

/**
 * The grid marks, as two strips along the top and left of the view rather
 * than on the pages. Drawn on the pages, the top ones scrolled away with the
 * first page and the left ones went off the side when zoomed in, so the marks
 * were gone just when a student was placing something further down. Here they
 * stay in view and are measured off whichever page is under them, so they
 * still match where auto-align puts things at any zoom.
 *
 * The numbers are centimetres from the page's top or left edge, on the same
 * scale as the ruler, so a student can read how far they moved something.
 */
export function GridRulers({
  view,
  scroller,
  zoom,
  pxPerCm,
}: {
  view: RefObject<HTMLDivElement | null>;
  scroller: RefObject<HTMLDivElement | null>;
  zoom: number;
  pxPerCm: number;
}) {
  const { language } = useLanguage();
  const [ticks, setTicks] = useState<Ticks>(NONE);
  // Read by `measure`, which the scroll listener keeps from the first render.
  const scale = useRef(pxPerCm);
  scale.current = pxPerCm;
  const numbers = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });

  function tick(i: number, step: number): Tick {
    const major = i % 4 === 0;
    const numbered = major || step >= ROOM_FOR_EVERY_NUMBER;
    return { at: 0, major, cm: numbered ? (i * step) / scale.current : undefined };
  }

  function measure() {
    const box = view.current?.getBoundingClientRect();
    const el = scroller.current;
    if (!box || !el) return;
    const across: Ticks["across"] = [];
    const down: Ticks["down"] = [];
    let measuredAcross = false;
    for (const page of el.querySelectorAll<HTMLElement>(".doc-page")) {
      const r = page.getBoundingClientRect();
      if (r.bottom < box.top || r.top > box.bottom) continue;
      const step = r.width * GRID_STEP;
      if (step <= 0) continue;
      // Marks along the top come from the first page in view: every page in a
      // stack is the same width, so any of them would give the same marks.
      if (!measuredAcross) {
        measuredAcross = true;
        const first = Math.max(1, Math.ceil((box.left - r.left) / step));
        for (let i = first; i * step < r.width && r.left + i * step <= box.right; i++) {
          across.push({ ...tick(i, step), at: r.left + i * step - box.left });
        }
      }
      // Down the side, each page counts from its own top edge, as auto-align does.
      const first = Math.max(1, Math.ceil((box.top - r.top) / step));
      for (let i = first; i * step < r.height && r.top + i * step <= box.bottom; i++) {
        down.push({ ...tick(i, step), at: r.top + i * step - box.top });
      }
    }
    setTicks({ across, down, width: box.width, height: box.height });
  }

  // Again after every zoom, once the pages have been drawn at their new size.
  useLayoutEffect(measure, [zoom, pxPerCm]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // One measure per frame however fast the scroll events come.
    let frame = 0;
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    el.addEventListener("scroll", soon, { passive: true });
    // The pane being resized, and pages arriving as a PDF loads.
    const observer = new ResizeObserver(soon);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", soon);
      observer.disconnect();
    };
    // `measure` reads only refs, so the listeners never need replacing.
  }, []);

  return (
    <>
      <svg className="grid-ruler grid-ruler-top" width={ticks.width} height={STRIP} aria-hidden>
        {ticks.across.map((t) => {
          const x = Math.round(t.at) + 0.5;
          return (
            <g key={t.at} className={t.major ? "major" : undefined}>
              <line x1={x} y1={0} x2={x} y2={t.major ? MAJOR_TICK : TICK} />
              {t.cm !== undefined && (
                <text x={x + 3} y={STRIP - 3}>
                  {numbers.format(t.cm)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <svg className="grid-ruler grid-ruler-left" width={STRIP} height={ticks.height} aria-hidden>
        {ticks.down.map((t) => {
          const y = Math.round(t.at) + 0.5;
          return (
            <g key={t.at} className={t.major ? "major" : undefined}>
              <line x1={0} y1={y} x2={t.major ? MAJOR_TICK : TICK} y2={y} />
              {/* Turned to run up the strip, just above its tick. */}
              {t.cm !== undefined && (
                <text x={STRIP - 3} y={y - 3} transform={`rotate(-90 ${STRIP - 3} ${y - 3})`}>
                  {numbers.format(t.cm)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </>
  );
}
