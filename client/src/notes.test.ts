import type { Material, NoteFolder, WorkspaceSummary } from "@tilearn/shared";
import { describe, expect, it } from "vitest";
import { MESSAGES } from "./i18n/messages";
import { defaultNotesMaterial, describeNotes, folderOrder, inView, isStartAction, notesOrder, openingView, workspaceLink } from "./notes";

const summary = (updatedAt: string, change: Partial<WorkspaceSummary> = {}): WorkspaceSummary => ({
  updatedAt,
  marks: 0,
  notes: 0,
  boards: { mindmap: 0, flow: 0, cards: 0, table: 0, paper: 0 },
  edited: false,
  ...change,
});

const document = (id: string, createdAt: string, workspace?: WorkspaceSummary): Material => ({
  id,
  subject: null,
  title: id,
  source: { kind: "text", characters: 10 },
  createdAt,
  study: {},
  workspace,
});

describe("the home page's notes box", () => {
  it("lists every document, the one touched last first, whether worked on or only just added", () => {
    const list = notesOrder([
      document("worked-long-ago", "2026-08-01T00:00:00Z", summary("2026-09-01T10:00:00Z", { marks: 2 })),
      document("just-added", "2026-09-20T00:00:00Z"),
      document("worked-today", "2026-08-02T00:00:00Z", summary("2026-09-25T10:00:00Z", { notes: 1 })),
    ]);
    expect(list.map((m) => m.id)).toEqual(["worked-today", "just-added", "worked-long-ago"]);
  });

  it("points the tiles at the document touched last, or at nothing when there is none", () => {
    const worked = document("worked", "2026-08-01T00:00:00Z", summary("2026-09-25T10:00:00Z", { marks: 1 }));
    expect(defaultNotesMaterial([document("older", "2026-09-01T00:00:00Z"), worked])?.id).toBe("worked");
    expect(defaultNotesMaterial([])).toBeNull();
  });

  it("says what is there in whole phrases, in both languages, and nothing when it is empty", () => {
    const s = summary("x", { marks: 1, notes: 2, boards: { mindmap: 0, flow: 2, cards: 1, table: 0, paper: 0 }, edited: true });
    expect(describeNotes(s, MESSAGES.en.notes)).toBe("1 mark · 2 sticky notes · 2 flow diagrams · 1 flashcard deck · your edited copy");
    expect(describeNotes(s, MESSAGES.de.notes)).toBe("1 Markierung · 2 Notizzettel · 2 Ablaufdiagramme · 1 Kartenstapel · deine bearbeitete Version");
    expect(describeNotes(summary("x"), MESSAGES.en.notes)).toBe("");
  });

  it("counts tables and graphs drawn on the pages, so a document with only those does not look empty", () => {
    const s = summary("x", { tables: 1, graphs: 2 });
    expect(describeNotes(s, MESSAGES.en.notes)).toBe("1 table on the page · 2 graphs");
    expect(describeNotes(s, MESSAGES.de.notes)).toBe("1 Tabelle auf der Seite · 2 Graphen");
  });

  it("links a document of the student's own to /notes, and a subject's material to its subject", () => {
    expect(workspaceLink({ id: "abc", subject: null }, "flow")).toBe("/notes/abc?start=flow");
    expect(workspaceLink({ id: "abc", subject: "maths" })).toBe("/maths/abc/workspace");
    expect(isStartAction("markup")).toBe(true);
    expect(isStartAction("homework")).toBe(false);
  });
});

describe("folders in the notes box", () => {
  const folder = (id: string, name: string): NoteFolder => ({ id, name, createdAt: "2026-09-01T00:00:00Z" });
  const filed = (id: string, folderId?: string): Material => ({ ...document(id, "2026-09-01T00:00:00Z"), ...(folderId ? { folderId } : {}) });

  it("shows everything under All, and only a folder's own documents in a folder", () => {
    const documents = [filed("loose"), filed("physics-1", "physics"), filed("physics-2", "physics"), filed("maths-1", "maths")];
    expect(inView(documents, "all").map((m) => m.id)).toEqual(["loose", "physics-1", "physics-2", "maths-1"]);
    expect(inView(documents, "physics").map((m) => m.id)).toEqual(["physics-1", "physics-2"]);
    expect(inView(documents, "gone")).toEqual([]);
  });

  it("sorts folders the way a student reads them, numbers and all", () => {
    const sorted = folderOrder([folder("a", "Year 10"), folder("b", "chemistry"), folder("c", "Year 9"), folder("d", "Biology")], "en");
    expect(sorted.map((f) => f.name)).toEqual(["Biology", "chemistry", "Year 9", "Year 10"]);
  });

  it("reopens the folder the student last had open, unless it has since been deleted", () => {
    const folders = [folder("physics", "Physics")];
    expect(openingView("physics", folders)).toBe("physics");
    expect(openingView("deleted", folders)).toBe("all");
    expect(openingView(null, folders)).toBe("all");
    expect(openingView("all", folders)).toBe("all");
  });
});
