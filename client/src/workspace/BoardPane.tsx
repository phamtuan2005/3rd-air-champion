import type { Board, BoardKind } from "@tilearn/shared";
import { BOARD_KINDS } from "@tilearn/shared";
import { Plus, Redo2, Table as TableIcon, Trash2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../i18n";
import { BOARD_ICONS, ICON_STROKE } from "../icons";
import { CardsBoard } from "./CardsBoard";
import { DiagramCanvas } from "./DiagramCanvas";
import { PaperBoardView } from "./PaperBoardView";
import { TableBoardView } from "./TableBoardView";
import type { Undoable } from "./useWorkspace";

interface Props {
  boards: Undoable<Board[]>;
  activeId: string | null;
  onActivate: (id: string | null) => void;
  onCreate: (kind: BoardKind) => void;
  /** The card just sent over from the document, if any. */
  focusCard: string | null;
}

export function BoardPane({ boards, activeId, onActivate, onCreate, focusCard }: Props) {
  const { t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const active = boards.value.find((b) => b.id === activeId) ?? null;
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menuOpen]);

  // Ctrl+Z undoes on whichever side the pointer is over; see DocumentPane.
  const hovered = useRef(false);
  const { undo, redo } = boards;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!hovered.current || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      if ((event.target as HTMLElement).closest("textarea, input, [contenteditable]")) return;
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  function replace(next: Board, key: string | null = null) {
    boards.set((all) => all.map((b) => (b.id === next.id ? next : b)), key);
  }

  function create(kind: BoardKind) {
    setMenuOpen(false);
    onCreate(kind);
  }

  function remove(board: Board) {
    if (!confirm(t.workspace.confirmDeleteBoard(board.title || t.workspace.kinds[board.kind]))) return;
    const index = boards.value.indexOf(board);
    const rest = boards.value.filter((b) => b.id !== board.id);
    boards.set(rest);
    onActivate(rest[Math.min(index, rest.length - 1)]?.id ?? null);
  }

  return (
    <section
      className="board-pane"
      aria-label={t.workspace.boards}
      onPointerEnter={() => (hovered.current = true)}
      onPointerLeave={() => (hovered.current = false)}
    >
      <div className="pane-toolbar board-tabs">
        <div className="board-tab-list" role="tablist" aria-label={t.workspace.boards}>
          {boards.value.map((board) => {
            const Icon = BOARD_ICONS[board.kind];
            return (
              <button
                key={board.id}
                type="button"
                role="tab"
                aria-selected={board.id === activeId}
                className={`board-tab${board.id === activeId ? " active" : ""}`}
                onClick={() => onActivate(board.id)}
              >
                <Icon size={16} strokeWidth={ICON_STROKE} aria-hidden />
                <span>{board.title || t.workspace.kinds[board.kind]}</span>
              </button>
            );
          })}
        </div>
        {/* A table is what students reach for most while taking notes, and
            inside the New board menu nobody found it. One click, no menu. */}
        <button type="button" className="button-quiet small-button quick-table" onClick={() => onCreate("table")} title={t.workspace.newTable}>
          <TableIcon size={16} strokeWidth={ICON_STROKE} aria-hidden />
          <span className="quick-table-label">{t.workspace.newTable}</span>
        </button>
        <div className="new-board" ref={menu}>
          <button type="button" className="button-quiet small-button" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
            <Plus size={16} strokeWidth={ICON_STROKE} aria-hidden />
            {t.workspace.newBoard}
          </button>
          {menuOpen && (
            <div className="menu" role="menu">
              {BOARD_KINDS.map((kind) => {
                const Icon = BOARD_ICONS[kind];
                return (
                  <button key={kind} type="button" role="menuitem" onClick={() => create(kind)}>
                    <Icon size={18} strokeWidth={ICON_STROKE} aria-hidden />
                    <span>
                      <strong>{t.workspace.kinds[kind]}</strong>
                      <span className="muted small">{t.workspace.kindBlurbs[kind]}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {active ? (
        <>
          <div className="board-head">
            <input
              className="board-title"
              value={active.title}
              maxLength={200}
              aria-label={t.workspace.boardName}
              placeholder={t.workspace.kinds[active.kind]}
              onChange={(e) => replace({ ...active, title: e.target.value }, `title-${active.id}`)}
            />
            <div className="tool-group">
              <button type="button" className="icon-button" onClick={boards.undo} disabled={!boards.canUndo} aria-label={t.workspace.undo} title={t.workspace.undo}>
                <Undo2 size={18} strokeWidth={ICON_STROKE} aria-hidden />
              </button>
              <button type="button" className="icon-button" onClick={boards.redo} disabled={!boards.canRedo} aria-label={t.workspace.redo} title={t.workspace.redo}>
                <Redo2 size={18} strokeWidth={ICON_STROKE} aria-hidden />
              </button>
              <button type="button" className="icon-button" onClick={() => remove(active)} aria-label={t.workspace.deleteBoard} title={t.workspace.deleteBoard}>
                <Trash2 size={18} strokeWidth={ICON_STROKE} aria-hidden />
              </button>
            </div>
          </div>
          <div className="board-body">
            <BoardView board={active} boards={boards} focusCard={focusCard} />
          </div>
        </>
      ) : (
        <div className="board-empty">
          <p>{t.workspace.empty}</p>
          <div className="board-kinds">
            {BOARD_KINDS.map((kind) => {
              const Icon = BOARD_ICONS[kind];
              return (
                <button key={kind} type="button" className="card board-kind" onClick={() => create(kind)}>
                  <span className="title-icon" aria-hidden>
                    <Icon size={22} strokeWidth={ICON_STROKE} />
                  </span>
                  <strong>{t.workspace.kinds[kind]}</strong>
                  <span className="muted small">{t.workspace.kindBlurbs[kind]}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * One board's own view, whatever its kind. Shared by the board pane and the
 * presentation, so a board looks and works the same in both, and a change
 * made while presenting is saved and undoable like any other.
 */
export function BoardView({ board, boards, focusCard = null }: { board: Board; boards: Undoable<Board[]>; focusCard?: string | null }) {
  function replace(next: Board, key: string | null = null) {
    boards.set((all) => all.map((b) => (b.id === next.id ? next : b)), key);
  }

  // Changes a board from its newest version rather than the one this render
  // saw: a pen or an eraser can send several changes before the next render,
  // and each would otherwise undo the one before it.
  function updater<B extends Board>(id: string) {
    return (change: (board: B) => B, key: string | null = null) =>
      boards.set((all) => all.map((b) => (b.id === id ? change(b as B) : b)), key);
  }

  if (board.kind === "cards") return <CardsBoard key={board.id} board={board} onChange={replace} focusCard={focusCard} />;
  if (board.kind === "table") return <TableBoardView key={board.id} board={board} update={updater(board.id)} />;
  if (board.kind === "paper") return <PaperBoardView key={board.id} board={board} update={updater(board.id)} history={boards} />;
  return <DiagramCanvas key={board.id} board={board} onChange={replace} />;
}
