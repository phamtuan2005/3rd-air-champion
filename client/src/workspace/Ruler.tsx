import { RotateCw } from "lucide-react";
import { useEffect, useRef } from "react";
import { useLanguage } from "../i18n";
import { ICON_STROKE } from "../icons";
import { snapAngle } from "./geometry";

/** Where the ruler lies over the pages: its centre in the view, and its angle in degrees. */
export interface RulerPlace {
  x: number;
  y: number;
  angle: number;
}

export const RULER_THICKNESS = 64;
const LENGTH = 640;
// Where 0 sits, in from the ruler's left end, like the blank bit on a real one.
const ZERO = 14;

/**
 * A ruler lying over the pages, like the one in a pencil case. Drag it to
 * move it, turn it by the knob or the mouse wheel, and a pen that touches
 * down beside either long edge draws a straight line along it (InkLayer does
 * that part). It stays put on the screen while the pages scroll under it.
 */
export function Ruler({ place, onMove, pxPerCm }: { place: RulerPlace; onMove: (place: RulerPlace) => void; pxPerCm: number }) {
  const { t } = useLanguage();
  const el = useRef<HTMLDivElement>(null);
  const drag = useRef<
    | { kind: "move"; x: number; y: number; from: RulerPlace }
    | { kind: "turn"; centre: { x: number; y: number }; offset: number; from: RulerPlace }
    | null
  >(null);
  const latest = useRef(place);
  latest.current = place;

  function pointerAngle(centre: { x: number; y: number }, event: { clientX: number; clientY: number }) {
    return (Math.atan2(event.clientY - centre.y, event.clientX - centre.x) * 180) / Math.PI;
  }

  function down(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    el.current!.setPointerCapture(event.pointerId);
    if ((event.target as HTMLElement).closest(".ruler-turn")) {
      const rect = el.current!.getBoundingClientRect();
      const centre = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      drag.current = { kind: "turn", centre, offset: place.angle - pointerAngle(centre, event), from: place };
    } else {
      drag.current = { kind: "move", x: event.clientX, y: event.clientY, from: place };
    }
  }

  function move(event: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    if (d.kind === "move") onMove({ ...d.from, x: d.from.x + event.clientX - d.x, y: d.from.y + event.clientY - d.y });
    else onMove({ ...d.from, angle: snapAngle(pointerAngle(d.centre, event) + d.offset) });
  }

  // The wheel turns it a degree a notch (Shift: 15), rather than scrolling the
  // pages under it, which is what a hand on the ruler means.
  useEffect(() => {
    const node = el.current!;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const step = (event.shiftKey ? 15 : 1) * Math.sign(event.deltaY || event.deltaX);
      onMove({ ...latest.current, angle: snapAngle(latest.current.angle + step, 0) });
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [onMove]);

  function key(event: React.KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };
    if (moves[event.key]) {
      event.preventDefault();
      const [dx, dy] = moves[event.key];
      onMove({ ...place, x: place.x + dx, y: place.y + dy });
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      onMove({ ...place, angle: snapAngle(place.angle + (event.key === "PageUp" ? -1 : 1), 0) });
    }
  }

  // Millimetre marks when they are far enough apart to see, else halves.
  const pxPerMm = pxPerCm / 10;
  const step = pxPerMm >= 3 ? 1 : 5;
  const ticks: { x: number; size: number; label?: number }[] = [];
  for (let mm = 0; ZERO + mm * pxPerMm <= LENGTH - 44; mm += step) {
    const x = ZERO + mm * pxPerMm;
    const labelEvery = pxPerCm >= 22 ? 10 : 50;
    ticks.push({ x, size: mm % 10 === 0 ? 16 : mm % 5 === 0 ? 11 : 6, label: mm % labelEvery === 0 ? mm / 10 : undefined });
  }
  const shown = Math.round(((place.angle % 360) + 360) % 360);

  return (
    <div
      ref={el}
      className="ruler"
      role="slider"
      tabIndex={0}
      aria-label={t.workspace.ruler}
      aria-valuenow={shown}
      aria-valuetext={`${shown}°`}
      title={t.workspace.rulerHelp}
      style={{
        width: LENGTH,
        height: RULER_THICKNESS,
        left: place.x - LENGTH / 2,
        top: place.y - RULER_THICKNESS / 2,
        transform: `rotate(${place.angle}deg)`,
      }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onKeyDown={key}
    >
      <svg width={LENGTH} height={RULER_THICKNESS} aria-hidden>
        {ticks.map(({ x, size, label }) => (
          <g key={x}>
            <line x1={x} x2={x} y1={0} y2={size} />
            <line x1={x} x2={x} y1={RULER_THICKNESS} y2={RULER_THICKNESS - size} />
            {label !== undefined && (
              <text x={x} y={size + 11} textAnchor="middle">
                {label}
              </text>
            )}
          </g>
        ))}
      </svg>
      <span className="ruler-angle">{shown}°</span>
      <span className="ruler-turn" title={t.workspace.rulerTurn}>
        <RotateCw size={16} strokeWidth={ICON_STROKE} aria-hidden />
      </span>
    </div>
  );
}
