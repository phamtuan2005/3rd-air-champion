import { PAPER_PATTERNS, type Annotation, type PaperBoard, type PaperPattern } from "@tilearn/shared";
import { FilePlus, FileX } from "lucide-react";
import { useCallback } from "react";
import { useLanguage } from "../i18n";
import { ICON_STROKE } from "../icons";
import { InkLayer } from "./InkLayer";
import { InkSurface, type History } from "./InkSurface";

// A4, portrait: the paper a school exercise book or a printer uses.
const A4_ASPECT = 29.7 / 21;
const A4_WIDTH_CM = 21;
const NO_ANNOTATIONS: Annotation[] = [];

interface Props {
  board: PaperBoard;
  update: (change: (board: PaperBoard) => PaperBoard, key?: string | null) => void;
  history: History;
}

/**
 * Blank, lined, squared or dotted paper to write on by hand, with the same
 * pen, highlighter, notes, lasso and ruler as the document beside it.
 */
export function PaperBoardView({ board, update, history }: Props) {
  const { t } = useLanguage();
  const setAnnotations = useCallback(
    (change: (all: Annotation[]) => Annotation[], key?: string | null) => update((b) => ({ ...b, annotations: change(b.annotations) }), key),
    [update],
  );

  function removeLastPage() {
    const last = board.pages - 1;
    const hasInk = board.annotations.some((a) => a.page === last);
    if (hasInk && !confirm(t.workspace.confirmRemovePage)) return;
    update((b) => ({ ...b, pages: b.pages - 1, annotations: b.annotations.filter((a) => a.page !== last) }));
  }

  const extra = (
    <div className="tool-group">
      <select
        className="paper-pattern"
        aria-label={t.workspace.pattern}
        title={t.workspace.pattern}
        value={board.pattern}
        onChange={(e) => update((b) => ({ ...b, pattern: e.target.value as PaperPattern }))}
      >
        {PAPER_PATTERNS.map((p) => (
          <option key={p} value={p}>
            {t.workspace.patterns[p]}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="icon-button"
        aria-label={t.workspace.addPage}
        title={t.workspace.addPage}
        disabled={board.pages >= 200}
        onClick={() => update((b) => ({ ...b, pages: b.pages + 1 }))}
      >
        <FilePlus size={18} strokeWidth={ICON_STROKE} aria-hidden />
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label={t.workspace.removeLastPage}
        title={t.workspace.removeLastPage}
        disabled={board.pages <= 1}
        onClick={removeLastPage}
      >
        <FileX size={18} strokeWidth={ICON_STROKE} aria-hidden />
      </button>
    </div>
  );

  return (
    <InkSurface
      label={board.title}
      annotations={board.annotations}
      setAnnotations={setAnnotations}
      history={history}
      canDraw
      pageWidthCm={A4_WIDTH_CM}
      pageCount={board.pages}
      toolbarExtra={extra}
      // The boards pane already has undo buttons and Ctrl+Z for every board.
      ownHistory={false}
    >
      {({ width, ink, byPage }) => (
        <div className="doc-pages">
          {Array.from({ length: board.pages }, (_, page) => (
            <div
              key={page}
              className={`doc-page paper paper-${board.pattern}`}
              data-page={page}
              // The ruling is drawn in real centimetres (--cm), so it keeps its
              // size against the writing at every zoom.
              style={{ width, height: width * A4_ASPECT, "--cm": `${width / A4_WIDTH_CM}px` } as React.CSSProperties}
            >
              <InkLayer page={page} aspect={A4_ASPECT} annotations={byPage.get(page) ?? NO_ANNOTATIONS} {...ink} />
            </div>
          ))}
        </div>
      )}
    </InkSurface>
  );
}
