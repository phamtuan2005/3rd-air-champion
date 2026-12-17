import { LANGUAGE_HEADER, type FormulaExplanationItem, type Material, type MoleculeLookup, type NoteFolder, type SavedWorkspace, type Workspace, type StudyItem, type StudyKind, type StudyOptions, type SubjectId } from "@tilearn/shared";
import { MESSAGES, currentLanguage } from "./i18n";

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const t = MESSAGES[currentLanguage()];
  // Tells the server which language to word its errors in.
  const headers = new Headers(init.headers);
  headers.set(LANGUAGE_HEADER, currentLanguage());
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers });
  } catch {
    throw new Error(t.serverUnreachable);
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error ?? t.somethingWrong, res.status);
  return body as T;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const api = {
  // Every subject at once, for the home page's dashboard.
  allMaterials: () => call<{ materials: Material[] }>("/materials").then((r) => r.materials),

  materials: (subject: SubjectId) => call<{ materials: Material[] }>(`/materials?subject=${subject}`).then((r) => r.materials),

  material: (id: string) => call<{ material: Material }>(`/materials/${id}`).then((r) => r.material),

  addFile(subject: SubjectId, file: File, title: string) {
    const form = new FormData();
    form.set("subject", subject);
    form.set("title", title);
    form.set("file", file);
    return call<{ material: Material }>("/materials", { method: "POST", body: form }).then((r) => r.material);
  },

  // One of the student's own documents from the home page's notes box: no
  // subject, so it gets a workspace but no summary or quiz.
  // With a folder id when a folder is open in the notes box, so it lands there.
  addDocument(file: File, folderId?: string) {
    const form = new FormData();
    form.set("file", file);
    if (folderId) form.set("folderId", folderId);
    return call<{ material: Material }>("/materials", { method: "POST", body: form }).then((r) => r.material);
  },

  addNotes: (text: string, title: string, folderId?: string) =>
    call<{ material: Material }>("/materials", json({ text, title, folderId })).then((r) => r.material),

  // The notes box's folders. Deleting one keeps the documents inside it.
  folders: () => call<{ folders: NoteFolder[] }>("/folders").then((r) => r.folders),

  addFolder: (name: string) => call<{ folder: NoteFolder }>("/folders", json({ name })).then((r) => r.folder),

  renameFolder: (id: string, name: string) =>
    call<{ folder: NoteFolder }>(`/folders/${id}`, { ...json({ name }), method: "PATCH" }).then((r) => r.folder),

  deleteFolder: (id: string) => call<void>(`/folders/${id}`, { method: "DELETE" }),

  // Null takes it out of whatever folder it was in.
  moveToFolder: (id: string, folderId: string | null) =>
    call<{ material: Material }>(`/materials/${id}`, { ...json({ folderId }), method: "PATCH" }).then((r) => r.material),

  addText: (subject: SubjectId, text: string, title: string) =>
    call<{ material: Material }>("/materials", json({ subject, text, title })).then((r) => r.material),

  addTopic: (subject: SubjectId, topic: string) =>
    call<{ material: Material }>("/materials", json({ subject, topic })).then((r) => r.material),

  deleteMaterial: (id: string) => call<void>(`/materials/${id}`, { method: "DELETE" }),

  fileUrl: (id: string) => `/api/materials/${id}/file`,

  // Pasted notes, or an uploaded .txt or .md, as words the workspace can show.
  materialText: (id: string) => call<{ text: string }>(`/materials/${id}/text`).then((r) => r.text),

  // Null until the student first marks something up or makes a board.
  workspace: (id: string) => call<{ workspace: SavedWorkspace | null }>(`/materials/${id}/workspace`).then((r) => r.workspace),

  /** A focus session's attempt, saved as a new copy of the upload so the original stays as it was. */
  saveAttempt: (id: string, title: string, workspace: Workspace) =>
    call<{ material: Material }>(`/materials/${id}/attempts`, json({ title, workspace })).then((r) => r.material),
  saveWorkspace: (id: string, workspace: Workspace) =>
    call<{ workspace: SavedWorkspace }>(`/materials/${id}/workspace`, { ...json(workspace), method: "PUT" }).then((r) => r.workspace),

  study: <K extends StudyKind>(id: string, kind: K) =>
    call<{ item: StudyItem<K> | null }>(`/materials/${id}/study/${kind}`).then((r) => r.item),

  generate: <K extends StudyKind>(id: string, kind: K, options: StudyOptions) =>
    call<{ item: StudyItem<K>; material: Material }>(`/materials/${id}/study/${kind}`, json(options)),

  // A formula is addressed by its English name whatever language the student is
  // in, because that is what the sheet files it under on both sides.
  formulaExplanation: (subject: SubjectId, topicId: string, englishName: string) =>
    call<{ item: FormulaExplanationItem | null }>(formulaPath(subject, topicId, englishName)).then((r) => r.item),

  explainFormula: (subject: SubjectId, topicId: string, englishName: string) =>
    call<{ item: FormulaExplanationItem }>(formulaPath(subject, topicId, englishName), { method: "POST" }).then((r) => r.item),

  // A molecule's structure from its name. Free: a name parser, not Claude.
  molecule: (name: string) => call<{ molecule: MoleculeLookup }>("/molecules", json({ name })).then((r) => r.molecule),
};

const formulaPath = (subject: SubjectId, topicId: string, englishName: string) =>
  `/formulas/${subject}/${topicId}/${encodeURIComponent(englishName)}`;
