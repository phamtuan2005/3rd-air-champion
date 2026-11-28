import type { Board } from "@tilearn/shared";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../i18n";
import { BOARD_ICONS, ICON_STROKE } from "../icons";
import { BoardView } from "./BoardPane";
import type { Undoable } from "./useWorkspace";

interface Props {
  boards: Undoable<Board[]>;
  /** The board to start on: the one that was open. */
  startId: string | null;
  onClose: () => void;
}

/**
 * The student's boards one at a time, filling the screen, for showing a class
 * or a study group. Each board is the real one rather than a picture of it, so
 * a mind map can still be dragged around and a flashcard still turns over —
 * and anything changed while presenting is saved like any other change.
 */
export function Presentation({ boards, startId, onClose }: Props) {
  const { t } = useLanguage();
  const all = boards.value;
  const [at, setAt] = useState(() => Math.max(0, all.findIndex((b) => b.id === startId)));
  // An undo while presenting can take a board away.
  const index = Math.min(at, all.length - 1);
  const board = all[index];
  const stage = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);

  // Arrow keys, and Page Up / Page Down, which is what a presentation clicker
  // sends. Never while typing, and never a key a board has already used (the
  // ruler moves on the arrow keys while it has focus).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if ((event.target as HTMLElement).closest("textarea, input, select, [contenteditable]")) return;
      if (event.key === "ArrowRight" || event.key === "PageDown") {
        event.preventDefault();
        setAt((i) => Math.min(i + 1, boards.value.length - 1));
      } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        setAt((i) => Math.max(i - 1, 0));
      } else if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [boards.value.length, onClose]);

  // Focus moves into the presentation, so a screen reader announces it and
  // the keys above reach it straight away -- and back to whatever opened it
  // (the Present button) when it closes, rather than to the top of the page.
  //
  // Everything else on the page is made inert meanwhile: aria-modal alone
  // left Tab walking into the workspace behind, and keys meant for the board
  // on show reaching the document pane underneath it.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const quieted: HTMLElement[] = [];
    for (let el: HTMLElement | null = dialog.current; el && el !== document.body; el = el.parentElement) {
      for (const sibling of el.parentElement?.children ?? []) {
        if (sibling !== el && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          quieted.push(sibling);
        }
      }
    }
    stage.current?.focus();
    return () => {
      for (const el of quieted) el.inert = false;
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // Undo can take away every board while presenting. Showing nothing would
  // leave an empty overlay over an inert page; there is nothing to present,
  // so it ends.
  useEffect(() => {
    if (!board) onClose();
  }, [board, onClose]);

  if (!board) return null;
  const Icon = BOARD_ICONS[board.kind];
  const title = board.title || t.workspace.kinds[board.kind];

  return (
    <div ref={dialog} className="presentation" role="dialog" aria-modal="true" aria-label={t.workspace.presenting}>
      <header className="presentation-head">
        <h2 className="presentation-title">
          <Icon size={22} strokeWidth={ICON_STROKE} aria-hidden />
          <span>{title}</span>
        </h2>
        <p className="presentation-count muted" aria-live="polite">
          {t.workspace.slideOf(index + 1, all.length)}
        </p>
        <div className="presentation-nav">
          <button type="button" className="icon-button" onClick={() => setAt(index - 1)} disabled={index === 0} aria-label={t.workspace.previousBoard} title={t.workspace.previousBoard}>
            <ChevronLeft size={20} strokeWidth={ICON_STROKE} aria-hidden />
          </button>
          <button type="button" className="icon-button" onClick={() => setAt(index + 1)} disabled={index === all.length - 1} aria-label={t.workspace.nextBoard} title={t.workspace.nextBoard}>
            <ChevronRight size={20} strokeWidth={ICON_STROKE} aria-hidden />
          </button>
          <button type="button" className="button-quiet small-button" onClick={onClose}>
            <X size={16} strokeWidth={ICON_STROKE} aria-hidden />
            {t.workspace.stopPresenting}
          </button>
        </div>
      </header>
      <div className="presentation-stage" ref={stage} tabIndex={-1}>
        <BoardView key={board.id} board={board} boards={boards} />
      </div>
      <p className="presentation-hint small muted">{t.workspace.presentHint}</p>
    </div>
  );
}
