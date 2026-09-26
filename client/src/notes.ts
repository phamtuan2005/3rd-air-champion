import { BOARD_KINDS, type Material, type WorkspaceSummary } from "@tilearn/shared";
import type { Messages } from "./i18n/messages";

// The home page's notes box: the student's own documents, and the links that
// open a workspace ready to go.

/** What a tile on the home page starts: marking up, or a new board of a kind. */
export const START_ACTIONS = ["markup", ...BOARD_KINDS] as const;
export type StartAction = (typeof START_ACTIONS)[number];

export function isStartAction(value: unknown): value is StartAction {
  return typeof value === "string" && (START_ACTIONS as readonly string[]).includes(value);
}

export function workspaceLink(material: Pick<Material, "id" | "subject">, start?: StartAction): string {
  const page = material.subject ? `/${material.subject}/${material.id}/workspace` : `/notes/${material.id}`;
  return `${page}${start ? `?start=${start}` : ""}`;
}

/** When a document was last touched: last worked on, or else added. */
const touched = (m: Material) => m.workspace?.updatedAt ?? m.createdAt;

/** The student's documents, the one touched most recently first. */
export function notesOrder<M extends Material>(documents: M[]): M[] {
  return [...documents].sort((a, b) => touched(b).localeCompare(touched(a)));
}

/** The document the tiles open until the student picks another: the one touched last. */
export function defaultNotesMaterial<M extends Material>(documents: M[]): M | null {
  return notesOrder(documents)[0] ?? null;
}

/** "3 marks · 1 mind map · your edited copy", leaving out whatever is zero. Empty when there is nothing. */
export function describeNotes(summary: WorkspaceSummary, t: Messages["notes"]): string {
  const parts: string[] = [];
  if (summary.marks) parts.push(t.marks(summary.marks));
  if (summary.notes) parts.push(t.stickyNotes(summary.notes));
  if (summary.texts) parts.push(t.texts(summary.texts));
  for (const kind of BOARD_KINDS) if (summary.boards[kind]) parts.push(t.boards[kind](summary.boards[kind]));
  if (summary.edited) parts.push(t.edited);
  return parts.join(" · ");
}
