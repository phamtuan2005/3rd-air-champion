import type { HexColour } from "@tilearn/shared";
import { readHex } from "./colour";

// Taking a colour off the document, for writing in the exact red of a diagram
// or highlighting in the yellow the textbook uses.
//
// Two ways, because browsers differ:
//  · Chrome and Edge have an EyeDropper built in. It picks the exact colour of
//    any pixel on screen -- the page, a student's own ink, anything.
//  · Firefox and Safari do not. There the next click on a document page reads
//    the pixel from the page's own picture (the canvas PDF pages are drawn on,
//    or a photo). That sees the document but not ink drawn over it, which is
//    a layer of its own.

interface EyeDropperApi {
  open(): Promise<{ sRGBHex: string }>;
}
declare global {
  interface Window {
    EyeDropper?: new () => EyeDropperApi;
  }
}

export const hasEyeDropper = () => typeof window !== "undefined" && typeof window.EyeDropper === "function";

const byte = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");

// The EyeDropper says "#rrggbb" in Chrome, but the spec allows "rgb(...)".
export function readScreenColour(value: string): HexColour | null {
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(value.trim());
  return rgb ? (`#${byte(+rgb[1])}${byte(+rgb[2])}${byte(+rgb[3])}` as HexColour) : readHex(value);
}

/** The browser's own eyedropper. Null when the student pressed Esc. */
export async function dropFromScreen(): Promise<HexColour | null> {
  try {
    const { sRGBHex } = await new window.EyeDropper!().open();
    return readScreenColour(sRGBHex);
  } catch {
    return null;
  }
}

function pixel(source: CanvasImageSource, rect: DOMRect, width: number, height: number, clientX: number, clientY: number): HexColour | null {
  const x = Math.floor(((clientX - rect.left) / rect.width) * width);
  const y = Math.floor(((clientY - rect.top) / rect.height) * height);
  if (x < 0 || y < 0 || x >= width || y >= height) return null;
  const spare = document.createElement("canvas");
  spare.width = 1;
  spare.height = 1;
  const ctx = spare.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff"; // a see-through pixel is the white page behind it
  ctx.fillRect(0, 0, 1, 1);
  ctx.drawImage(source, x, y, 1, 1, 0, 0, 1, 1);
  try {
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return `#${byte(r)}${byte(g)}${byte(b)}` as HexColour;
  } catch {
    return null; // a picture from another site, which the browser will not let us read
  }
}

/** The colour of the document page at a point on screen, or null where there is none. */
export function sampleDocument(clientX: number, clientY: number): HexColour | null {
  for (const el of document.elementsFromPoint(clientX, clientY)) {
    const rect = el.getBoundingClientRect();
    if (el instanceof HTMLCanvasElement) return pixel(el, rect, el.width, el.height, clientX, clientY);
    if (el instanceof HTMLImageElement && el.complete) return pixel(el, rect, el.naturalWidth, el.naturalHeight, clientX, clientY);
  }
  return null;
}

/**
 * Without a built-in eyedropper: waits for the next click and reads the page
 * there. The click is swallowed, so it does not also draw a dot or place a
 * note. Esc gives up.
 */
export function pickFromDocument(): Promise<HexColour | null> {
  return new Promise((resolve) => {
    document.body.classList.add("colour-sampling");
    const swallow = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    const finish = (colour: HexColour | null) => {
      document.body.classList.remove("colour-sampling");
      document.removeEventListener("pointerdown", down, true);
      window.removeEventListener("keydown", key, true);
      resolve(colour);
    };
    // The rest of this press -- its pointerup and the click after it -- is
    // ours too, however long the button is held. The click follows the
    // pointerup in the same go, so it is let through again a tick later.
    //
    // These used to come off only on the next pointerup here. A press let go
    // outside the window never sends one, so the swallowers stayed and ate
    // the student's next click somewhere else entirely. Now they also come
    // off when the press is cancelled, a new one starts, the window loses
    // focus, after the one click they are there for, and in any case after a
    // few seconds.
    let safety = 0;
    const release = () => {
      clearTimeout(safety);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", release, true);
      document.removeEventListener("pointerdown", release, true);
      window.removeEventListener("blur", release);
      document.removeEventListener("click", swallowOnce, true);
    };
    const swallowOnce = (event: Event) => {
      swallow(event);
      release();
    };
    const up = (event: PointerEvent) => {
      swallow(event);
      document.removeEventListener("pointerup", up, true);
      setTimeout(release, 0);
    };
    const down = (event: PointerEvent) => {
      swallow(event);
      document.addEventListener("pointerup", up, true);
      document.addEventListener("pointercancel", release, true);
      // Added while this pointerdown is being delivered, so it first hears the
      // next one: a new press means this one is over, wherever it ended.
      document.addEventListener("pointerdown", release, true);
      window.addEventListener("blur", release);
      document.addEventListener("click", swallowOnce, true);
      safety = window.setTimeout(release, 5000);
      finish(sampleDocument(event.clientX, event.clientY));
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      swallow(event);
      finish(null);
    };
    document.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key, true);
  });
}
