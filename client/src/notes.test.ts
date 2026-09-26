import type { Material, WorkspaceSummary } from "@tilearn/shared";
import { describe, expect, it } from "vitest";
import { MESSAGES } from "./i18n/messages";
import { defaultNotesMaterial, describeNotes, isStartAction, notesOrder, workspaceLink } from "./notes";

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

  it("links a document of the student's own to /notes, and a subject's material to its subject", () => {
    expect(workspaceLink({ id: "abc", subject: null }, "flow")).toBe("/notes/abc?start=flow");
    expect(workspaceLink({ id: "abc", subject: "maths" })).toBe("/maths/abc/workspace");
    expect(isStartAction("markup")).toBe(true);
    expect(isStartAction("homework")).toBe(false);
  });
});
