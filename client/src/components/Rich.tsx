import "katex/contrib/mhchem";
import { memo, useLayoutEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { normaliseDisplayMath, splitSideBySide } from "../markdown";

// Everything Claude writes is Markdown with LaTeX in it, so every piece of
// generated text goes through here. react-markdown does not render raw HTML,
// which keeps a crafted upload from injecting markup into the page.
//
// mhchem must register with the same KaTeX copy rehype-katex uses. If \ce{...}
// ever shows up red, check `npm ls katex` for a second copy.

// Made once, not per render. A new component each render made React throw
// away and rebuild the text on every update, and a mind-map box re-renders
// between the two clicks of a double-click, so the browser saw the clicks land
// on different elements and never fired the double-click that opens the box.
const INLINE = { p: ({ children }: { children?: React.ReactNode }) => <span>{children}</span> };

const REMARK_PLUGINS = [remarkMath];
const REHYPE_PLUGINS = [rehypeKatex];

// Memoised on its text: notes and text boxes on a workspace page sit inside
// the ink layer, which re-renders on every pointer move while the student
// draws, and running Markdown and KaTeX again for every box each time made
// the pen lag behind. Only the text (a string) and `inline` decide what it
// draws, so equal props are the same picture.
export const Rich = memo(function Rich({ children, inline = false }: { children: string; inline?: boolean }) {
  return (
    <ReactMarkdown remarkPlugins={REMARK_PLUGINS} rehypePlugins={REHYPE_PLUGINS} components={inline ? INLINE : undefined}>
      {normaliseDisplayMath(children)}
    </ReactMarkdown>
  );
});

// KaTeX's own size for display maths, from katex.css.
const KATEX_EM = 1.21;
// Below this a formula gets hard to read, so it scrolls sideways instead.
const SMALLEST_SCALE = 0.6;

/**
 * A formula on its own. Display maths never wraps, and long formulas were cut
 * off at the edge of their card, worst on phones. Guessing widths from the
 * LaTeX was wrong too often, so this measures what KaTeX drew: when a line does
 * not fit, it asks for more room through onCramped, and if it still does not
 * fit, it shrinks the line until it does.
 */
export function Formula({ latex, onCramped }: { latex: string; onCramped?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const fit = () => {
      let cramped = false;
      for (const display of box.querySelectorAll<HTMLElement>(".katex-display")) {
        const katex = display.querySelector<HTMLElement>(".katex");
        if (!katex) continue;
        katex.style.fontSize = "";
        const available = display.clientWidth;
        const needed = display.scrollWidth;
        if (available === 0 || needed <= available + 1) continue;
        cramped = true;
        const scale = Math.max(SMALLEST_SCALE, (available / needed) * 0.98);
        katex.style.fontSize = `${KATEX_EM * scale}em`;
      }
      if (cramped) onCramped?.();
    };
    fit();
    // Refitting inside the ResizeObserver callback resized the card while the
    // browser was still delivering size changes, which it reports as a
    // "ResizeObserver loop" error. Waiting for the next frame avoids that, and
    // folds several changes in one frame into a single refit.
    let frame = 0;
    const refitSoon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    const observer = new ResizeObserver(refitSoon);
    observer.observe(box);
    // KaTeX's fonts arrive after the first render and make formulas wider
    // without resizing the box, so measure again once they have loaded.
    document.fonts.addEventListener("loadingdone", refitSoon);
    let active = true;
    document.fonts.ready.then(() => active && refitSoon());
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", refitSoon);
    };
  }, [latex, onCramped]);

  return (
    <div ref={ref}>
      <Rich>{splitSideBySide(latex).map((part) => `$$\n${part}\n$$`).join("\n\n")}</Rich>
    </div>
  );
}
