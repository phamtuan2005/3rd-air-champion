import type { StudyKind, SubjectId } from "@tilearn/shared";
import { Atom, DraftingCompass, FileText, FlaskConical, ListChecks, Map as MapIcon, Sigma, Timer, type LucideIcon } from "lucide-react";

// One icon per subject and one per study kind, reused everywhere those appear
// (tiles, titles, tabs, the rail), so a student learns each icon once.
export const SUBJECT_ICONS: Record<SubjectId, LucideIcon> = {
  maths: Sigma,
  physics: Atom,
  chemistry: FlaskConical,
  engineering: DraftingCompass,
};
export const KIND_ICONS: Record<StudyKind, LucideIcon> = { summary: FileText, overview: MapIcon, quiz: ListChecks, exam: Timer };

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
