import type { Annotation, Material } from "@tilearn/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Rich } from "../components/Rich";
import { useLanguage } from "../i18n";
import { InkLayer, type InkProps } from "./InkLayer";
import { InkSurface } from "./InkSurface";
import { PdfPage, usePdf, type PageSize } from "./PdfPages";
import { fromSource } from "./table";
import type { DocumentState, Undoable } from "./useWorkspace";

type DocumentKind = "pdf" | "image" | "text" | "none";

export function documentKind(material: Material): DocumentKind {
  const { source } = material;
  if (source.kind === "text") return "text";
  if (source.kind === "topic") return "none";
  if (source.mediaType === "application/pdf") return "pdf";
  if (source.mediaType.startsWith("image/")) return "image";
  return "text";
}

const NO_ANNOTATIONS: Annotation[] = [];
// PDF sizes are in points, 72 to the inch.
const CM_PER_POINT = 2.54 / 72;
// A text document is laid out once on a sheet of A4 width (21cm at the CSS
// 96 to the inch) and then scaled to the pane, like a PDF page, rather than
// reflowing. It used to reflow, with the zoom setting the font size, and so it
// could take no ink at all: a mark stored against the page would have landed
// on different words at every zoom and pane width. Students could only type on
// pasted notes while every other document took the pen and sticky notes.
const A4_WIDTH_CM = 21;
const A4_ASPECT = 29.7 / 21;
const SHEET_WIDTH = Math.round((A4_WIDTH_CM / 2.54) * 96);

interface Props {
  material: Material;
  doc: Undoable<DocumentState>;
  // Left out where there are no boards to add to: a focus session works on
  // the document alone, and offering "Add to board" there would do nothing.
  onAddToBoard?: (text: string) => void;
  onMakeTable?: (text: string) => void;
}

export function DocumentPane({ material, doc, onAddToBoard, onMakeTable }: Props) {
  const { t } = useLanguage();
  const kind = documentKind(material);
  const [editingText, setEditingText] = useState(false);
  const { pdf, sizes, failed } = usePdf(kind === "pdf" ? api.fileUrl(material.id) : null);

  const set = doc.set;
  const setAnnotations = useCallback(
    (change: (all: Annotation[]) => Annotation[], key?: string | null) => set((d) => ({ ...d, annotations: change(d.annotations) }), key),
    [set],
  );

  // A text document's notes as written, which still have the line breaks and
  // tabs that drawing them as Markdown takes away; see fromSource.
  const source = useRef<string | null>(null);
  const makeTable = onMakeTable && ((selected: string) => onMakeTable((kind === "text" && source.current && fromSource(source.current, selected)) || selected));

  if (kind === "none") {
    return (
      <section className="doc-pane" aria-label={material.title}>
        <p className="notice doc-empty">{t.workspace.noDocument}</p>
      </section>
    );
  }

  return (
    <InkSurface
      label={material.title}
      annotations={doc.value.annotations}
      setAnnotations={setAnnotations}
      history={doc}
      // While editing, the notes are a plain text box with nowhere to put ink.
      // The marks wait on the page and come back on Read.
      canDraw={kind !== "text" || !editingText}
      pageWidthCm={kind === "text" ? A4_WIDTH_CM : sizes[0] && sizes[0].width * CM_PER_POINT}
      pageCount={sizes.length}
      toolbarExtra={kind === "text" && <TextModeSwitch editing={editingText} onChange={setEditingText} />}
      onAddToBoard={onAddToBoard}
      onMakeTable={makeTable}
    >
      {({ width, zoom, ink, byPage }) => {
        if (kind === "text")
          return (
            <TextDocument
              materialId={material.id}
              doc={doc}
              zoom={zoom}
              width={width}
              editing={editingText}
              source={source}
              annotations={byPage.get(0) ?? NO_ANNOTATIONS}
              ink={ink}
            />
          );
        if (kind === "image") return <ImageDocument url={api.fileUrl(material.id)} alt={material.title} width={width} annotations={byPage.get(0) ?? NO_ANNOTATIONS} ink={ink} />;
        if (failed) return <p className="notice notice-error doc-empty">{t.workspace.documentFailed}</p>;
        if (!pdf) return <p className="muted doc-empty">{t.workspace.openingDocument}</p>;
        // Pages keep their own proportions but share one width, the way a PDF
        // reader lays out a document with a landscape page in it.
        return (
          <div className="doc-pages">
            {sizes.map((size, index) => (
              <PdfPage key={index} pdf={pdf} index={index} size={size} width={width} annotations={byPage.get(index) ?? NO_ANNOTATIONS} {...ink} />
            ))}
          </div>
        );
      }}
    </InkSurface>
  );
}

function ImageDocument({ url, alt, width, annotations, ink }: { url: string; alt: string; width: number; annotations: Annotation[]; ink: InkProps }) {
  const { t } = useLanguage();
  const [size, setSize] = useState<PageSize | null>(null);
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="notice notice-error doc-empty">{t.workspace.documentFailed}</p>;
  const aspect = size ? size.height / size.width : 0.75;
  return (
    <div className="doc-pages">
      <div className="doc-page" data-page={0} style={{ width, height: size ? width * aspect : undefined }}>
        <img
          src={url}
          alt={alt}
          draggable={false}
          onLoad={(e) => setSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
          onError={() => setFailed(true)}
        />
        {size && <InkLayer page={0} aspect={aspect} annotations={annotations} {...ink} />}
      </div>
    </div>
  );
}

function TextModeSwitch({ editing, onChange }: { editing: boolean; onChange: (editing: boolean) => void }) {
  const { t } = useLanguage();
  return (
    <div className="segmented" role="group">
      <button type="button" className={editing ? "" : "active"} aria-pressed={!editing} onClick={() => onChange(false)}>
        {t.workspace.readNotes}
      </button>
      <button type="button" className={editing ? "active" : ""} aria-pressed={editing} onClick={() => onChange(true)}>
        {t.workspace.editNotes}
      </button>
    </div>
  );
}

function TextDocument({
  materialId,
  doc,
  zoom,
  width,
  editing,
  source,
  annotations,
  ink,
}: {
  materialId: string;
  doc: Undoable<DocumentState>;
  zoom: number;
  width: number;
  editing: boolean;
  source: { current: string | null };
  annotations: Annotation[];
  ink: InkProps;
}) {
  const { t } = useLanguage();
  const [original, setOriginal] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const lastTyped = useRef({ at: 0, key: "" });
  // The sheet's height at its own width, so the page is as long as the notes
  // (never shorter than A4) and the ink layer knows its shape.
  const [sheetHeight, setSheetHeight] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const sheet = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) return;
    // offsetHeight ignores the scaling transform: it is the height at SHEET_WIDTH.
    observer.current = new ResizeObserver(() => setSheetHeight(el.offsetHeight));
    observer.current.observe(el);
  }, []);

  useEffect(() => {
    api.materialText(materialId).then(setOriginal, () => setFailed(true));
  }, [materialId]);

  if (failed) return <p className="notice notice-error doc-empty">{t.workspace.documentFailed}</p>;
  if (original === null) return <p className="muted doc-empty">{t.workspace.openingDocument}</p>;
  const text = doc.value.editedText ?? original;
  source.current = text;

  function type(value: string) {
    // A pause of a couple of seconds starts a new undo step, so undo takes back
    // the last burst of typing rather than everything since the page opened.
    const now = Date.now();
    if (now - lastTyped.current.at > 2000) lastTyped.current.key = `type-${now}`;
    lastTyped.current.at = now;
    doc.set((d) => ({ ...d, editedText: value === original ? null : value }), lastTyped.current.key);
  }

  const edited = doc.value.editedText !== null && (
    <p className="notice small">
      {t.workspace.editedCopy}{" "}
      <button
        type="button"
        className="link-button"
        onClick={() => {
          if (confirm(t.workspace.confirmOriginal)) doc.set((d) => ({ ...d, editedText: null }));
        }}
      >
        {t.workspace.backToOriginal}
      </button>
    </p>
  );

  if (editing) {
    return (
      <div className="doc-text" style={{ fontSize: `${zoom}rem` }}>
        {edited}
        {/* Ink is kept against where words sat on the page, not against the
            words themselves, so an edit can leave a mark beside the wrong line. */}
        {annotations.length > 0 && <p className="notice small">{t.workspace.marksStayPut}</p>}
        <textarea className="doc-text-editor" value={text} onChange={(e) => type(e.target.value)} spellCheck aria-label={t.workspace.editNotes} />
      </div>
    );
  }

  const aspect = Math.max(A4_ASPECT, sheetHeight / SHEET_WIDTH);
  return (
    <div className="doc-pages">
      {edited && (
        <div className="doc-text-notice" style={{ width }}>
          {edited}
        </div>
      )}
      <div className="doc-page doc-text-page" data-page={0} style={{ width, height: width * aspect }}>
        <div ref={sheet} className="doc-text-sheet prose" style={{ width: SHEET_WIDTH, transform: `scale(${width / SHEET_WIDTH})` }}>
          <Rich>{text}</Rich>
        </div>
        {sheetHeight > 0 && <InkLayer page={0} aspect={aspect} annotations={annotations} {...ink} />}
      </div>
    </div>
  );
}
