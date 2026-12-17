import { BOARD_KINDS, type Material, type NoteFolder, type WorkspaceSummary } from "@tilearn/shared";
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
  if (summary.tables) parts.push(t.pageTables(summary.tables));
  if (summary.graphs) parts.push(t.pageGraphs(summary.graphs));
  if (summary.molecules) parts.push(t.molecules(summary.molecules));
  for (const kind of BOARD_KINDS) if (summary.boards[kind]) parts.push(t.boards[kind](summary.boards[kind]));
  if (summary.edited) parts.push(t.edited);
  return parts.join(" · ");
}

/** Which folder the notes box is showing: every document, or one folder's. */
export type FolderView = "all" | string;

/** The documents a view shows. A folder that has gone shows nothing. */
export function inView<M extends Material>(documents: M[], view: FolderView): M[] {
  return view === "all" ? documents : documents.filter((m) => m.folderId === view);
}

/** Folders by name, the way a student reads them, so "Year 9" comes before "Year 10". */
export function folderOrder(folders: NoteFolder[], locale: string): NoteFolder[] {
  return [...folders].sort((a, b) => a.name.localeCompare(b.name, locale, { numeric: true, sensitivity: "base" }));
}

/**
 * The view to open with: the folder the student last had open, as long as it
 * still exists, so coming back from a workspace lands in the same folder.
 */
export function openingView(remembered: string | null, folders: NoteFolder[]): FolderView {
  return remembered && folders.some((f) => f.id === remembered) ? remembered : "all";
}

const FOLDER_KEY = "tilearn.notesFolder";

export function rememberFolderView(view: FolderView): void {
  try {
    localStorage.setItem(FOLDER_KEY, view);
  } catch {
    // Blocked storage: the box just opens on All next time.
  }
}

export function readFolderView(): string | null {
  try {
    return localStorage.getItem(FOLDER_KEY);
  } catch {
    return null;
  }
}
