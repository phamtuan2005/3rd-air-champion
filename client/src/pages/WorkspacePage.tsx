import { isSubjectId, subjectText, type Board, type BoardKind, type DiagramBoard, type Material, type TableBoard } from "@tilearn/shared";
import { Columns2, Maximize2, Minimize2, PanelLeft, PanelRight, Presentation as PresentIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useLanguage } from "../i18n";
import { ICON_STROKE } from "../icons";
import { BoardPane } from "../workspace/BoardPane";
import { DocumentPane } from "../workspace/DocumentPane";
import { Presentation } from "../workspace/Presentation";
import { isStartAction } from "../notes";
import { childPosition, newId, rootOf } from "../workspace/geometry";
import { emptyTable, parseTable, withCell, withRow } from "../workspace/table";
import { useWorkspace, type SaveState } from "../workspace/useWorkspace";

export default function WorkspacePage() {
  // Reached as /:subject/:id/workspace for a subject's material, or as
  // /notes/:id for one of the student's own documents, which has no subject.
  const { subject, id } = useParams();
  if (!id || (subject !== undefined && !isSubjectId(subject))) return <Navigate to="/" replace />;
  return <Workspace key={id} id={id} />;
}

type Layout = "document" | "both" | "boards";

// Where the divider sits and which sides are showing are the student's taste
// rather than part of their work, so they live in the browser, not on the server.
const LAYOUT_KEY = "tilearn.workspace.layout";
const SPLIT_KEY = "tilearn.workspace.split";

function stored<T>(key: string, fallback: T, valid: (value: unknown) => value is T): T {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    return valid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not remembered, but it still works for this visit.
  }
}

const isLayout = (v: unknown): v is Layout => v === "document" || v === "both" || v === "boards";
const isSplit = (v: unknown): v is number => typeof v === "number" && v >= 0.2 && v <= 0.8;

function useNarrow() {
  const query = "(max-width: 900px)";
  const [narrow, setNarrow] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setNarrow(list.matches);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, []);
  return narrow;
}

/**
 * Asks the browser for real full screen (no tabs, no address bar) while
 * `wanted` is true, and hands it back when it turns false. The page's own
 * full-screen layout does not wait for this: an iPhone has no full screen for
 * a web page, and a browser may refuse, and either way the workspace should
 * still fill the window. `onLeft` runs when the browser leaves full screen by
 * itself — Esc is the browser's key for that, and the page never sees it.
 */
function useBrowserFullscreen(wanted: boolean, onLeft: () => void) {
  const ours = useRef(false);
  const left = useRef(onLeft);
  left.current = onLeft;

  useEffect(() => {
    const root = document.documentElement;
    if (wanted && !document.fullscreenElement && root.requestFullscreen) {
      root.requestFullscreen().then(
        () => (ours.current = true),
        () => {},
      );
    } else if (!wanted && ours.current && document.fullscreenElement) {
      ours.current = false;
      void document.exitFullscreen().catch(() => {});
    }
  }, [wanted]);

  useEffect(() => {
    const onChange = () => {
      if (document.fullscreenElement || !ours.current) return;
      ours.current = false;
      left.current();
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Leaving the workspace (a link, the back button) gives full screen back.
  useEffect(
    () => () => {
      if (ours.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    },
    [],
  );
}

function Workspace({ id }: { id: string }) {
  const { language, t } = useLanguage();
  const [material, setMaterial] = useState<Material | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const workspace = useWorkspace(id);
  const [activeBoard, setActiveBoard] = useState<string | null>(null);
  const [focusCard, setFocusCard] = useState<string | null>(null);
  const [layout, setLayoutState] = useState<Layout>(() => stored(LAYOUT_KEY, "both", isLayout));
  const [split, setSplit] = useState(() => stored(SPLIT_KEY, 0.55, isSplit));
  const narrow = useNarrow();
  const panes = useRef<HTMLDivElement>(null);
  // Not remembered between visits, unlike the layout: coming back to a page
  // that has swallowed the whole screen, with no menu in sight, is confusing.
  const [full, setFull] = useState(false);
  const [presenting, setPresenting] = useState(false);
  // Esc in the browser's full screen ends the presentation first, if one is
  // running, and otherwise the full-screen workspace.
  useBrowserFullscreen(full || presenting, () => {
    if (presenting) setPresenting(false);
    else setFull(false);
  });

  useEffect(() => {
    api.material(id).then(setMaterial, (e: Error) => setMissing(e.message));
  }, [id]);

  // Open on the first board once they have loaded.
  const boards = workspace.boards;
  useEffect(() => {
    if (workspace.loaded && activeBoard === null && boards.value.length > 0) setActiveBoard(boards.value[0].id);
  }, [workspace.loaded, activeBoard, boards.value]);

  // Arrived from a tile in the home page's notes box: start what it said,
  // once. The ?start= is then taken off the address, so reloading the page
  // does not make a second new board.
  const [search, setSearch] = useSearchParams();
  const start = search.get("start");
  const started = useRef(false);
  useEffect(() => {
    if (!workspace.loaded || !material || started.current || !isStartAction(start)) return;
    started.current = true;
    if (start === "markup") {
      if (layout === "boards") setLayout(narrow ? "document" : "both");
    } else {
      createBoard(start);
      if (narrow) setLayout("boards");
    }
    setSearch({}, { replace: true });
  });

  // An undo can take away the board on screen.
  useEffect(() => {
    if (activeBoard && !boards.value.some((b) => b.id === activeBoard)) setActiveBoard(boards.value[0]?.id ?? null);
  }, [activeBoard, boards.value]);

  useEffect(() => {
    if (material) document.title = `${material.title} · TiLearn`;
    return () => {
      document.title = "TiLearn";
    };
  }, [material]);

  // Stable, so the presentation's key listener is not torn down every render.
  const closePresentation = useCallback(() => setPresenting(false), []);

  function setLayout(next: Layout) {
    setLayoutState(next);
    store(LAYOUT_KEY, next);
  }

  function newBoard(kind: BoardKind, all: Board[]): Board {
    const same = all.filter((b) => b.kind === kind).length;
    const title = same === 0 ? t.workspace.kinds[kind] : `${t.workspace.kinds[kind]} ${same + 1}`;
    if (kind === "cards") return { id: newId(), kind, title, cards: [] };
    if (kind === "table") return { id: newId(), kind, title, rows: emptyTable(), header: true };
    // Squared, like a maths exercise book: the most useful for sums and sketches.
    if (kind === "paper") return { id: newId(), kind, title, pattern: "squares", pages: 1, annotations: [] };
    const first =
      kind === "mindmap"
        ? { id: newId(), x: 0, y: 0, text: material?.title ?? "", colour: "blue" as const, shape: "rounded" as const }
        : { id: newId(), x: 0, y: 0, text: t.workspace.firstStep, colour: "green" as const, shape: "terminal" as const };
    return { id: newId(), kind, title, nodes: [first], edges: [] } satisfies DiagramBoard;
  }

  function createBoard(kind: BoardKind) {
    const board = newBoard(kind, boards.value);
    boards.set((all) => [...all, board]);
    setActiveBoard(board.id);
    if (layout === "document") setLayout("both");
  }

  /**
   * Text selected in the document goes onto the board that is open: a new
   * card whose front is the text, a new branch of the mind map from its
   * centre, the next step at the bottom of a flow diagram, a new row of a
   * table, or a sticky note on the first sheet of paper. With no board yet, it
   * starts a mind map, the most common first thing to make.
   */
  function addToBoard(text: string) {
    const clipped = text.slice(0, 2000);
    let target = boards.value.find((b) => b.id === activeBoard) ?? null;
    let next = boards.value;
    if (!target) {
      target = newBoard("mindmap", next);
      next = [...next, target];
    }
    const put = (updated: Board) => boards.set(next.map((b) => (b.id === updated.id ? updated : b)));
    if (target.kind === "cards") {
      const card = { id: newId(), front: clipped, back: "" };
      put({ ...target, cards: [...target.cards, card] });
      setFocusCard(card.id);
    } else if (target.kind === "table") {
      // Into the last row when it is still empty, like a fresh table's, else a new row.
      const rows = target.rows;
      const last = rows.length - 1;
      const filled = rows[last].every((c) => c === "") ? rows : withRow(rows, rows.length);
      put({ ...target, rows: withCell(filled, { row: filled.length - 1, column: 0 }, clipped) });
    } else if (target.kind === "paper") {
      // Down the left of the first page, one under another, so several do not stack up.
      const onFirst = target.annotations.filter((a) => a.kind === "note" && a.page === 0).length;
      const note = { id: newId(), kind: "note" as const, page: 0, colour: "yellow" as const, x: 0.05, y: Math.min(1.3, 0.05 + onFirst * 0.08), text: clipped.slice(0, 4000) };
      put({ ...target, annotations: [...target.annotations, note] });
    } else {
      const diagram: DiagramBoard = target;
      const parent =
        diagram.kind === "mindmap" ? rootOf(diagram) : [...diagram.nodes].sort((a, b) => b.y - a.y)[0];
      const at = parent ? childPosition(diagram, parent.id) : { x: 0, y: 0 };
      const node = { id: newId(), ...at, text: clipped, colour: "ink" as const, shape: diagram.kind === "flow" ? ("box" as const) : ("rounded" as const) };
      const updated: DiagramBoard = {
        ...diagram,
        nodes: [...diagram.nodes, node],
        edges: parent ? [...diagram.edges, { id: newId(), from: parent.id, to: node.id, label: "" }] : diagram.edges,
      };
      put(updated);
    }
    setActiveBoard(target.id);
    if (layout === "document") setLayout(narrow ? "boards" : "both");
  }

  /**
   * Selected text as a new table board: a table in the document, or a list,
   * one row per line. Always a new board rather than rows added to an open
   * table, whose columns would rarely line up with the selection's.
   */
  function makeTable(text: string) {
    const rows = parseTable(text);
    const board = { ...(newBoard("table", boards.value) as TableBoard), rows, header: rows.length > 1 && rows[0].length > 1 };
    boards.set((all) => [...all, board]);
    setActiveBoard(board.id);
    if (layout === "document") setLayout(narrow ? "boards" : "both");
  }

  // ---- The divider ----------------------------------------------------------

  function startResize(event: React.PointerEvent<HTMLDivElement>) {
    const el = event.currentTarget;
    el.setPointerCapture(event.pointerId);
    const rect = panes.current!.getBoundingClientRect();
    const move = (e: PointerEvent) => setSplit(Math.min(0.8, Math.max(0.2, (e.clientX - rect.left) / rect.width)));
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      setSplit((s) => {
        store(SPLIT_KEY, s);
        return s;
      });
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  }

  function nudge(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowLeft" ? -0.05 : event.key === "ArrowRight" ? 0.05 : 0;
    if (!step) return;
    event.preventDefault();
    setSplit((s) => {
      const next = Math.min(0.8, Math.max(0.2, s + step));
      store(SPLIT_KEY, next);
      return next;
    });
  }

  if (missing) {
    return (
      <div className="card">
        <p>{missing}</p>
        <Link to="/">{t.material.backToSubjects}</Link>
      </div>
    );
  }
  if (workspace.loadError) return <p className="notice notice-error">{workspace.loadError}</p>;
  if (!material || !workspace.loaded) return <p className="muted">{t.workspace.loading}</p>;

  const subject = material.subject && subjectText(material.subject, language);
  // On a phone there is only room for one side at a time.
  const shown: Layout = narrow && layout === "both" ? "document" : layout;
  const columns =
    shown === "both" ? `minmax(0, ${split}fr) 10px minmax(0, ${1 - split}fr)` : "minmax(0, 1fr)";

  return (
    <div className={`workspace${material.subject ? ` subject-${material.subject}` : ""}${full ? " workspace-full" : ""}`}>
      <header className="workspace-head">
        <div>
          {subject ? (
            <nav className="crumbs">
              <Link to="/">{t.subjects}</Link> / <Link to={`/${material.subject}`}>{subject.name}</Link> /{" "}
              <Link to={`/${material.subject}/${material.id}`}>{material.title}</Link>
            </nav>
          ) : (
            <nav className="crumbs">
              <Link to="/">{t.notes.title}</Link>
            </nav>
          )}
          {/* A subject's material has a page of its own, named in the crumbs;
              a document of the student's own only has this one. */}
          <h1 className="workspace-title">{subject ? t.workspace.tab : material.title}</h1>
        </div>
        <SaveStatus state={workspace.saveState} error={workspace.saveError} onRetry={() => void workspace.retry()} />
        <div className="segmented layout-switch" role="group" aria-label={t.workspace.layout}>
          <button type="button" className={shown === "document" ? "active" : ""} aria-pressed={shown === "document"} onClick={() => setLayout("document")}>
            <PanelLeft size={16} strokeWidth={ICON_STROKE} aria-hidden /> {t.workspace.documentOnly}
          </button>
          {!narrow && (
            <button type="button" className={shown === "both" ? "active" : ""} aria-pressed={shown === "both"} onClick={() => setLayout("both")}>
              <Columns2 size={16} strokeWidth={ICON_STROKE} aria-hidden /> {t.workspace.sideBySide}
            </button>
          )}
          <button type="button" className={shown === "boards" ? "active" : ""} aria-pressed={shown === "boards"} onClick={() => setLayout("boards")}>
            <PanelRight size={16} strokeWidth={ICON_STROKE} aria-hidden /> {t.workspace.boardsOnly}
          </button>
        </div>
        <div className="workspace-actions">
          <button
            type="button"
            className="button-quiet small-button"
            onClick={() => setPresenting(true)}
            disabled={boards.value.length === 0}
            title={boards.value.length === 0 ? t.workspace.presentNeedsBoard : undefined}
          >
            <PresentIcon size={16} strokeWidth={ICON_STROKE} aria-hidden /> {t.workspace.present}
          </button>
          <button type="button" className="button-quiet small-button" aria-pressed={full} onClick={() => setFull((f) => !f)}>
            {full ? <Minimize2 size={16} strokeWidth={ICON_STROKE} aria-hidden /> : <Maximize2 size={16} strokeWidth={ICON_STROKE} aria-hidden />}
            {full ? t.workspace.leaveFullScreen : t.workspace.fullScreen}
          </button>
        </div>
      </header>

      <div ref={panes} className="workspace-panes" style={{ gridTemplateColumns: columns }}>
        {/* Hidden rather than unmounted, so switching sides keeps the page the
            student had scrolled to and the board they had zoomed into. */}
        <div className="pane-slot" hidden={shown === "boards"}>
          <DocumentPane material={material} doc={workspace.document} onAddToBoard={addToBoard} onMakeTable={makeTable} />
        </div>
        {shown === "both" && (
          <div
            className="divider"
            role="separator"
            aria-orientation="vertical"
            aria-valuenow={Math.round(split * 100)}
            aria-valuemin={20}
            aria-valuemax={80}
            aria-label={t.workspace.resize}
            title={t.workspace.resize}
            tabIndex={0}
            onPointerDown={startResize}
            onKeyDown={nudge}
          />
        )}
        <div className="pane-slot" hidden={shown === "document"}>
          <BoardPane boards={boards} activeId={activeBoard} onActivate={setActiveBoard} onCreate={createBoard} focusCard={focusCard} />
        </div>
      </div>
      {presenting && <Presentation boards={boards} startId={activeBoard} onClose={closePresentation} />}
    </div>
  );
}

function SaveStatus({ state, error, onRetry }: { state: SaveState; error: string | null; onRetry: () => void }) {
  const { t } = useLanguage();
  if (state === "failed") {
    return (
      <p className="save-status failed small" role="alert">
        {t.workspace.failed} {error}{" "}
        <button type="button" className="link-button" onClick={onRetry}>
          {t.workspace.retry}
        </button>
      </p>
    );
  }
  return (
    <p className={`save-status ${state} small muted`} aria-live="polite">
      {state === "saved" ? t.workspace.saved : state === "saving" ? t.workspace.saving : t.workspace.unsaved}
    </p>
  );
}
