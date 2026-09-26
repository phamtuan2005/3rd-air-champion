import type { BoardKind, StudyKind, SubjectId } from "@tilearn/shared";
import { Atom, DraftingCompass, GalleryVerticalEnd, Highlighter, Network, NotebookPen, PenTool, Table, Workflow, FileText, FlaskConical, ListChecks, Map as MapIcon, Sigma, Timer, type LucideIcon } from "lucide-react";

// One icon per subject and one per study kind, reused everywhere those appear
// (tiles, titles, tabs, the rail), so a student learns each icon once.
export const SUBJECT_ICONS: Record<SubjectId, LucideIcon> = {
  maths: Sigma,
  physics: Atom,
  chemistry: FlaskConical,
  engineering: DraftingCompass,
};
export const KIND_ICONS: Record<StudyKind, LucideIcon> = { summary: FileText, overview: MapIcon, quiz: ListChecks, exam: Timer };

export const WORKSPACE_ICON: LucideIcon = PenTool;
// Here rather than in workspace/, so the home page's notes box can use them
// without pulling the whole workspace into the first download.
export const BOARD_ICONS: Record<BoardKind, LucideIcon> = {
  mindmap: Network,
  flow: Workflow,
  cards: GalleryVerticalEnd,
  table: Table,
  paper: NotebookPen,
};
export const MARK_UP_ICON: LucideIcon = Highlighter;

export const ICON_STROKE = 1.75;

/** The subject's icon in its outlined square, drawn in the subject colour. */
export function SubjectIcon({ subject, size = 26 }: { subject: SubjectId; size?: number }) {
  const Icon = SUBJECT_ICONS[subject];
  return (
    <span className="title-icon" aria-hidden>
      <Icon className="icon" size={size} strokeWidth={ICON_STROKE} />
    </span>
  );
}
