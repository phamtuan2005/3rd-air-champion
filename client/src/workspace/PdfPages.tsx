import type { Annotation } from "@tilearn/shared";
import { GlobalWorkerOptions, TextLayer, getDocument, type PDFDocumentProxy, type RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { memo, useEffect, useRef, useState } from "react";
import { InkLayer, type InkProps } from "./InkLayer";

// The worker parses the PDF off the main thread, so a 200-page lecture does
// not freeze the page while it opens. Vite serves it as its own file.
GlobalWorkerOptions.workerSrc = workerUrl;

// A canvas this big already takes ~64 MB; past it, browsers (Safari on an
// iPad first) silently draw nothing. Deep zoom gets a little softer instead.
const MAX_CANVAS_PIXELS = 16_000_000;

export interface PageSize {
  width: number;
  height: number;
}

/**
 * Opens a PDF and reads every page's size, so the pages can be laid out before
 * any is drawn. Null for a material that is not a PDF: hooks cannot be called
 * only sometimes, so this one takes "nothing to open" instead.
 */
export function usePdf(url: string | null) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [sizes, setSizes] = useState<PageSize[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const task = getDocument({ url });
    task.promise
      .then(async (doc) => {
        const all: PageSize[] = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const { width, height } = page.getViewport({ scale: 1 });
          all.push({ width, height });
        }
        if (cancelled) return;
        setSizes(all);
        setPdf(doc);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      void task.destroy();
    };
  }, [url]);

  return { pdf, sizes, failed };
}

interface PageProps extends InkProps {
  pdf: PDFDocumentProxy;
  index: number;
  size: PageSize;
  /** On-screen width of the page in CSS pixels. */
  width: number;
  annotations: Annotation[];
}

/**
 * One page. It is only drawn once it scrolls near the screen, and redrawn at
 * the new size after a zoom settles; until then the old drawing is stretched,
 * which looks soft for a moment rather than blank.
 */
export const PdfPage = memo(function PdfPage({ pdf, index, size, width, annotations, ...ink }: PageProps) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const aspect = size.height / size.width;

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "150% 0px" });
    observer.observe(holder.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return;
    let task: RenderTask | null = null;
    let textLayer: TextLayer | null = null;
    let cancelled = false;
    // Wait for the zoom to settle: a pinch fires dozens of sizes a second and
    // each full redraw of a page takes tens of milliseconds.
    const timer = setTimeout(async () => {
      const page = await pdf.getPage(index + 1);
      if (cancelled || !canvas.current || !text.current) return;
      const scale = width / size.width;
      const viewport = page.getViewport({ scale });
      const wanted = window.devicePixelRatio || 1;
      const density = Math.min(wanted, Math.sqrt(MAX_CANVAS_PIXELS / (viewport.width * viewport.height)));

      // Drawn onto a spare canvas and swapped in when done, so the page does
      // not flash white while the sharper version is drawn.
      const next = document.createElement("canvas");
      next.width = Math.floor(viewport.width * density);
      next.height = Math.floor(viewport.height * density);
      task = page.render({ canvas: next, viewport, transform: density === 1 ? undefined : [density, 0, 0, density, 0, 0] });
      try {
        await task.promise;
      } catch {
        return; // cancelled by a newer zoom
      }
      if (cancelled || !canvas.current) return;
      canvas.current.width = next.width;
      canvas.current.height = next.height;
      canvas.current.getContext("2d")!.drawImage(next, 0, 0);

      // The invisible text over the drawing, so a student can select words
      // and copy them onto a board.
      const container = text.current;
      container.replaceChildren();
      container.style.setProperty("--total-scale-factor", String(scale));
      textLayer = new TextLayer({ textContentSource: page.streamTextContent(), container, viewport });
      await textLayer.render().catch(() => undefined);
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      task?.cancel();
      textLayer?.cancel();
    };
  }, [near, pdf, index, width, size.width]);

  return (
    <div ref={holder} className="doc-page" data-page={index} style={{ width, height: width * aspect }}>
      <canvas ref={canvas} aria-hidden />
      <div ref={text} className="textLayer" />
      <InkLayer page={index} aspect={aspect} annotations={annotations} {...ink} />
    </div>
  );
});
