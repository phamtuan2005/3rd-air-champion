import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FormulaExplanation, StudyContentByKind, StudyKind } from "@tilearn/shared";
import { createApp } from "./app.js";
import { GenerationError, sourceBlocks, type ExplainRequest, type Generator } from "./generate.js";
import { MaterialStore } from "./store.js";

const PDF = Buffer.from("%PDF-1.4\n%fake but starts right\n");
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

const quiz: StudyContentByKind["quiz"] = {
  title: "Quiz",
  questions: [
    { question: "$1+1$?", options: ["1", "2", "3", "4"], correct_option: 1, explanation: "", topic: "adding" },
    { question: "broken", options: ["1", "2"], correct_option: 7, explanation: "", topic: "adding" },
  ],
};

const explanation: FormulaExplanation = {
  in_short: "Force is mass times acceleration.",
  symbols: [{ symbol: "F", name: "force", unit: String.raw`	ext{N}`, meaning: "The resultant force." }],
  derivation: { start: "From the rate of change of momentum.", steps: [{ maths: "F = ma", why: "Constant mass." }] },
  conditions: ["Constant mass."],
  in_context: ["A trolley pushed across a bench."],
  pitfalls: ["Using one force instead of the resultant."],
};

class FakeGenerator implements Generator {
  calls: { kind: StudyKind; options: unknown }[] = [];
  explained: ExplainRequest[] = [];
  failWith?: Error;
  async generate<K extends StudyKind>(kind: K, _source: unknown, options: unknown): Promise<StudyContentByKind[K]> {
    this.calls.push({ kind, options });
    if (this.failWith) throw this.failWith;
    return quiz as StudyContentByKind[K];
  }
  async explain(request: ExplainRequest): Promise<FormulaExplanation> {
    this.explained.push(request);
    if (this.failWith) throw this.failWith;
    return explanation;
  }
}

let dataDir: string;
let store: MaterialStore;
let generator: FakeGenerator;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "tilearn-"));
  store = new MaterialStore(dataDir);
  generator = new FakeGenerator();
  app = createApp({ store, generator });
});

afterEach(async () => {
  await fs.rm(dataDir, { recursive: true, force: true });
});

describe("adding material", () => {
  it("keeps an uploaded PDF, titled after the file when no title is given", async () => {
    const res = await request(app).post("/api/materials").field("subject", "physics").attach("file", PDF, "Übung 3 Kräfte.pdf");
    expect(res.status).toBe(201);
    expect(res.body.material.title).toBe("Übung 3 Kräfte");
    expect(res.body.material.source).toMatchObject({ kind: "file", mediaType: "application/pdf" });

    const saved = await store.readSource(res.body.material.id);
    expect(saved?.file?.equals(PDF)).toBe(true);
  });

  it("refuses a file that only claims to be a PDF", async () => {
    const res = await request(app)
      .post("/api/materials")
      .field("subject", "maths")
      .attach("file", Buffer.from("MZ\x90\x00 not a pdf"), "notes.pdf");
    expect(res.status).toBe(415);
    expect(await store.list()).toHaveLength(0);
  });

  it("refuses formats Claude cannot read, and says what to do instead", async () => {
    const res = await request(app).post("/api/materials").field("subject", "maths").attach("file", Buffer.from("PK\x03\x04"), "notes.docx");
    expect(res.status).toBe(415);
    expect(res.body.error).toMatch(/PDF/);
  });

  it("accepts pasted notes and a bare topic", async () => {
    const pasted = await request(app).post("/api/materials").send({ subject: "chemistry", text: "Redox\nOIL RIG" });
    expect(pasted.status).toBe(201);
    expect(pasted.body.material.title).toBe("Redox");

    const topic = await request(app).post("/api/materials").send({ subject: "maths", topic: "Integration by parts" });
    expect(topic.status).toBe(201);
    expect(topic.body.material.source).toEqual({ kind: "topic", topic: "Integration by parts" });

    const maths = await request(app).get("/api/materials?subject=maths");
    expect(maths.body.materials).toHaveLength(1);
  });

  it("takes a student's own document with no subject, but gives it no summary or quiz", async () => {
    const file = await request(app).post("/api/materials").attach("file", PDF, "Lab report.pdf");
    expect(file.status).toBe(201);
    expect(file.body.material.subject).toBeNull();
    const pasted = await request(app).post("/api/materials").send({ text: "My own notes" });
    expect(pasted.body.material.subject).toBeNull();

    // Not under any subject's list, and never a paid request.
    expect((await request(app).get("/api/materials?subject=physics")).body.materials).toHaveLength(0);
    const study = await request(app).post(`/api/materials/${file.body.material.id}/study/quiz`).send({});
    expect(study.status).toBe(400);
    expect(generator.calls).toHaveLength(0);
  });

  it("still needs a subject for a bare topic", async () => {
    expect((await request(app).post("/api/materials").send({ topic: "cells" })).status).toBe(400);
  });

  it("needs a known subject and something to learn from", async () => {
    expect((await request(app).post("/api/materials").send({ subject: "biology", topic: "cells" })).status).toBe(400);
    expect((await request(app).post("/api/materials").send({ subject: "maths" })).status).toBe(400);
  });
});

describe("study material", () => {
  async function addTopic() {
    const res = await request(app).post("/api/materials").send({ subject: "maths", topic: "Adding" });
    return res.body.material.id as string;
  }

  it("generates once, saves it, and serves the saved copy after", async () => {
    const id = await addTopic();
    const before = await request(app).get(`/api/materials/${id}/study/quiz`);
    expect(before.status).toBe(200);
    expect(before.body.item).toBeNull();
    expect((await request(app).get(`/api/materials/${id}/study/homework`)).status).toBe(404);

    const made = await request(app).post(`/api/materials/${id}/study/quiz`).send({ questionCount: 5, difficulty: "advanced" });
    expect(made.status).toBe(201);
    expect(made.body.material.study.quiz).toBeTruthy();
    expect(generator.calls[0].options).toEqual({ questionCount: 5, difficulty: "advanced", examMinutes: 60, language: "en" });

    const read = await request(app).get(`/api/materials/${id}/study/quiz`);
    expect(read.status).toBe(200);
    expect(read.body.item.content).toEqual(quiz);
    expect(generator.calls).toHaveLength(1);
  });

  it("rejects settings the app does not offer before spending a request", async () => {
    const id = await addTopic();
    const res = await request(app).post(`/api/materials/${id}/study/quiz`).send({ questionCount: 500 });
    expect(res.status).toBe(400);
    expect(generator.calls).toHaveLength(0);
  });

  it("passes a generation failure to the student with its own message", async () => {
    const id = await addTopic();
    generator.failWith = new GenerationError("tooLong", 422);
    const res = await request(app).post(`/api/materials/${id}/study/exam`).send({});
    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/Split it into chapters/);
    expect((await store.get(id))?.study.exam).toBeUndefined();
  });

  it("asks for material in the language the student has TiLearn in", async () => {
    const id = await addTopic();
    await request(app).post(`/api/materials/${id}/study/summary`).send({ language: "de" });
    expect(generator.calls[0].options).toMatchObject({ language: "de" });
    expect((await request(app).post(`/api/materials/${id}/study/summary`).send({ language: "fr" })).status).toBe(400);
  });
});

describe("language", () => {
  it("answers in German when the client asks for German, and in English otherwise", async () => {
    const german = await request(app).post("/api/materials").set("x-tilearn-language", "de").send({ subject: "biology", topic: "Zellen" });
    expect(german.body.error).toBe("Such dir Mathe, Physik, Chemie oder Ingenieurgrundlagen aus.");

    const english = await request(app).post("/api/materials").send({ subject: "biology", topic: "cells" });
    expect(english.body.error).toBe("Pick maths, physics, chemistry or engineering.");

    const unknown = await request(app).post("/api/materials").set("x-tilearn-language", "fr").send({ subject: "biology" });
    expect(unknown.body.error).toBe("Pick maths, physics, chemistry or engineering.");
  });

  it("words a generation failure in the student's language", async () => {
    const res = await request(app).post("/api/materials").send({ subject: "maths", topic: "Grenzwerte" });
    generator.failWith = new GenerationError("notConnected", 503);
    const failed = await request(app)
      .post(`/api/materials/${res.body.material.id}/study/quiz`)
      .set("x-tilearn-language", "de")
      .send({ language: "de" });
    expect(failed.status).toBe(503);
    expect(failed.body.error).toMatch(/noch nicht mit Claude verbunden/);
  });
});

describe("store", () => {
  it("treats ids that are not ours as missing, so a path cannot escape the data folder", async () => {
    expect(await store.get("../../etc")).toBeNull();
    expect(await store.readSource("..%2F..")).toBeNull();
    expect((await request(app).get("/api/materials/..%2F..%2Fsecrets")).status).toBe(404);
    expect((await request(app).delete("/api/materials/not-an-id")).status).toBe(404);
  });

  it("deletes a material and everything made from it", async () => {
    const res = await request(app).post("/api/materials").field("subject", "maths").attach("file", PNG, "board.png");
    const id = res.body.material.id;
    await request(app).post(`/api/materials/${id}/study/quiz`).send({});
    expect((await request(app).delete(`/api/materials/${id}`)).status).toBe(204);
    expect(await store.list()).toHaveLength(0);
  });
});

describe("what Claude is sent", () => {
  it("sends a PDF as a document, a photo as an image, notes as text and a topic on its own", async () => {
    const pdf = await store.create({
      subject: "physics",
      title: "Forces",
      source: { kind: "file", fileName: "forces.pdf", mediaType: "application/pdf", bytes: PDF.length },
      file: { bytes: PDF, extension: ".pdf" },
    });
    const photo = await store.create({
      subject: "maths",
      title: "Board",
      source: { kind: "file", fileName: "board.png", mediaType: "image/png", bytes: PNG.length },
      file: { bytes: PNG, extension: ".png" },
    });
    const notes = await store.create({ subject: "chemistry", title: "Redox", source: { kind: "text", characters: 7 }, text: "OIL RIG" });
    const topic = await store.create({ subject: "maths", title: "Limits", source: { kind: "topic", topic: "Limits" } });

    const blocks = async (id: string) => sourceBlocks((await store.readSource(id))!);
    expect(await blocks(pdf.id)).toMatchObject([{ type: "document", source: { type: "base64", media_type: "application/pdf" } }]);
    expect(await blocks(photo.id)).toMatchObject([{ type: "image", source: { type: "base64", media_type: "image/png" } }]);
    expect(await blocks(notes.id)).toMatchObject([{ type: "document", source: { type: "text", data: "OIL RIG" } }]);
    expect(await blocks(topic.id)).toEqual([{ type: "text", text: "Topic: Limits" }]);
  });
});

describe("explaining a formula", () => {
  const url = "/api/formulas/physics/forces/Newton%27s%20second%20law";

  it("explains a formula once, saves it, and serves the saved copy to everyone after", async () => {
    const before = await request(app).get(url);
    expect(before.status).toBe(200);
    expect(before.body.item).toBeNull();

    const made = await request(app).post(url);
    expect(made.status).toBe(201);
    expect(made.body.item.content).toEqual(explanation);
    expect(made.body.item.formula).toBe("Newton's second law");

    const read = await request(app).get(url);
    expect(read.body.item.content).toEqual(explanation);
    expect(generator.explained).toHaveLength(1);
  });

  // The formula never changes, so a second ask has nothing to remake and must
  // not quietly cost a second request.
  it("answers a second ask from the saved copy instead of paying again", async () => {
    await request(app).post(url);
    const again = await request(app).post(url);
    expect(again.status).toBe(200);
    expect(again.body.item.content).toEqual(explanation);
    expect(generator.explained).toHaveLength(1);
  });

  it("sends Claude the formula off the sheet, in the language the student is in", async () => {
    await request(app).post(url).set("x-tilearn-language", "de");
    expect(generator.explained[0]).toMatchObject({ subject: "physics", language: "de" });
    expect(generator.explained[0].formula.name).toBe("Zweites Newtonsches Gesetz");
    expect(generator.explained[0].formula.latex).toContain("F = ma");
  });

  // Filed under the English name, so the German explanation of the same formula
  // is a separate file rather than a separate formula.
  it("keeps the two languages apart under the one English name", async () => {
    await request(app).post(url);
    const german = await request(app).get(url).set("x-tilearn-language", "de");
    expect(german.body.item).toBeNull();
    await request(app).post(url).set("x-tilearn-language", "de");
    expect(generator.explained.map((e) => e.language)).toEqual(["en", "de"]);
    expect((await request(app).get(url)).body.item.language).toBe("en");
  });

  it("explains nothing that is not on the hand-checked sheet", async () => {
    for (const bad of [
      "/api/formulas/physics/forces/Made%20up%20law",
      "/api/formulas/physics/no-such-topic/Newton%27s%20second%20law",
      "/api/formulas/biology/forces/Newton%27s%20second%20law",
      "/api/formulas/physics/..%2F..%2Fsecrets/x",
    ]) {
      expect((await request(app).post(bad)).status, bad).toBe(404);
      expect((await request(app).get(bad)).status, bad).toBe(404);
    }
    expect(generator.explained).toHaveLength(0);
  });

  it("passes a failure on in the student's language and saves nothing", async () => {
    generator.failWith = new GenerationError("notConnected", 503);
    const res = await request(app).post(url).set("x-tilearn-language", "de");
    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/noch nicht mit Claude verbunden/);
    expect((await request(app).get(url)).body.item).toBeNull();
  });
});

describe("a student's workspace", () => {
  const workspace = {
    version: 1,
    annotations: [
      { id: "s1", kind: "pen", page: 0, colour: "red", width: 0.004, points: [0.1, 0.1, 0.2, 0.25] },
      { id: "n1", kind: "note", page: 1, colour: "yellow", x: 0.5, y: 0.7, text: "Ask about this in class" },
    ],
    editedText: null,
    boards: [
      {
        id: "b1",
        kind: "mindmap",
        title: "Forces",
        nodes: [
          { id: "a", x: 0, y: 0, text: "Forces", colour: "ink", shape: "rounded" },
          { id: "b", x: 200, y: 40, text: "$F = ma$", colour: "blue", shape: "rounded" },
        ],
        edges: [
          { id: "e1", from: "a", to: "b", label: "" },
          { id: "e2", from: "a", to: "gone", label: "" },
        ],
      },
      { id: "b2", kind: "cards", title: "Definitions", cards: [{ id: "c1", front: "Newton", back: "$1\,\text{kg m s}^{-2}$" }] },
    ],
  };

  async function addPdf() {
    const res = await request(app).post("/api/materials").field("subject", "physics").attach("file", PDF, "forces.pdf");
    return res.body.material.id as string;
  }

  it("starts empty, then keeps what was saved", async () => {
    const id = await addPdf();
    expect((await request(app).get(`/api/materials/${id}/workspace`)).body.workspace).toBeNull();

    const saved = await request(app).put(`/api/materials/${id}/workspace`).send(workspace);
    expect(saved.status).toBe(200);
    expect(saved.body.workspace.updatedAt).toBeTruthy();

    const read = await request(app).get(`/api/materials/${id}/workspace`);
    expect(read.body.workspace.annotations).toEqual(workspace.annotations);
    expect(read.body.workspace.boards[1]).toEqual(workspace.boards[1]);
  });

  it("notes on the material what is in it, for the home page's notes box", async () => {
    const id = await addPdf();
    await request(app).put(`/api/materials/${id}/workspace`).send(workspace);
    const listed = (await request(app).get("/api/materials")).body.materials[0];
    expect(listed.workspace).toMatchObject({ marks: 1, notes: 1, boards: { mindmap: 1, flow: 0, cards: 1 }, edited: false });
    expect(listed.workspace.updatedAt).toBeTruthy();
  });

  it("keeps tables and paper in shape: rows the same length, no ink on a page that is gone", async () => {
    const id = await addPdf();
    const boards = [
      { id: "t", kind: "table", title: "Results", header: true, rows: [["a", "b"], ["c"]] },
      {
        id: "p",
        kind: "paper",
        title: "Sketch",
        pattern: "dots",
        pages: 1,
        annotations: [
          { id: "kept", kind: "pen", page: 0, colour: "ink", width: 0.003, points: [0.1, 0.1, 0.2, 0.2] },
          { id: "gone", kind: "pen", page: 3, colour: "ink", width: 0.003, points: [0.1, 0.1, 0.2, 0.2] },
        ],
      },
    ];
    const saved = await request(app).put(`/api/materials/${id}/workspace`).send({ ...workspace, boards });
    expect(saved.status).toBe(200);
    expect(saved.body.workspace.boards[0].rows).toEqual([["a", "b"], ["c", ""]]);
    expect(saved.body.workspace.boards[1].annotations.map((a: { id: string }) => a.id)).toEqual(["kept"]);
    const listed = (await request(app).get("/api/materials")).body.materials[0];
    expect(listed.workspace.boards).toMatchObject({ table: 1, paper: 1 });
  });

  it("keeps text typed on a page, maths and chemistry included, and counts it for the home page", async () => {
    const id = await addPdf();
    const text = { id: "t1", kind: "text", page: 0, colour: "blue", x: 0.1, y: 0.2, size: 0.022, text: "$\\ce{2H2 + O2 -> 2H2O}$ and $\\frac{1}{2}mv^2$" };
    const saved = await request(app).put(`/api/materials/${id}/workspace`).send({ ...workspace, annotations: [text] });
    expect(saved.status).toBe(200);
    expect(saved.body.workspace.annotations).toEqual([text]);
    expect((await request(app).get("/api/materials")).body.materials[0].workspace).toMatchObject({ texts: 1, marks: 0, notes: 0 });
    // A size outside what the app offers is not stored.
    const tiny = await request(app).put(`/api/materials/${id}/workspace`).send({ ...workspace, annotations: [{ ...text, size: 0 }] });
    expect(tiny.status).toBe(400);
  });

  it("drops an arrow whose box is gone rather than drawing it to nowhere", async () => {
    const id = await addPdf();
    const saved = await request(app).put(`/api/materials/${id}/workspace`).send(workspace);
    expect(saved.body.workspace.boards[0].edges.map((e: { id: string }) => e.id)).toEqual(["e1"]);
  });

  it("refuses a workspace it does not recognise, and keeps the last good one", async () => {
    const id = await addPdf();
    await request(app).put(`/api/materials/${id}/workspace`).send(workspace);
    const bad = await request(app)
      .put(`/api/materials/${id}/workspace`)
      .set("x-tilearn-language", "de")
      .send({ ...workspace, boards: [{ id: "../x", kind: "mindmap", title: "", nodes: [], edges: [] }] });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toMatch(/Lad die Seite neu/);
    expect((await request(app).get(`/api/materials/${id}/workspace`)).body.workspace.boards).toHaveLength(2);
  });

  it("takes a heavily inked document past the usual 1 MB", async () => {
    const id = await addPdf();
    // About 2 MB of points: a long lecture scribbled on page by page.
    const points = Array.from({ length: 19_000 }, (_, i) => Math.round((i % 1000) * 1.23456) / 1000);
    const annotations = Array.from({ length: 12 }, (_, page) => ({ id: `s${page}`, kind: "pen", page, colour: "ink", width: 0.003, points }));
    const res = await request(app).put(`/api/materials/${id}/workspace`).send({ ...workspace, annotations });
    expect(res.status).toBe(200);
  });

  it("says a workspace is too big to save in the student's language", async () => {
    const id = await addPdf();
    const res = await request(app)
      .put(`/api/materials/${id}/workspace`)
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ ...workspace, editedText: "x".repeat(9 * 1024 * 1024) }));
    expect(res.status).toBe(413);
    expect(res.body.error).toMatch(/more than TiLearn can save/);
  });

  it("has nowhere to save for a material that is gone", async () => {
    const missing = "00000000-0000-4000-8000-000000000000";
    expect((await request(app).put(`/api/materials/${missing}/workspace`).send(workspace)).status).toBe(404);
    expect((await request(app).get(`/api/materials/${missing}/workspace`)).status).toBe(404);
  });

  it("goes when its material is deleted", async () => {
    const id = await addPdf();
    await request(app).put(`/api/materials/${id}/workspace`).send(workspace);
    await request(app).delete(`/api/materials/${id}`);
    expect(await store.getWorkspace(id)).toBeNull();
  });

  it("serves the words of pasted notes and text files, but not of a PDF", async () => {
    const pasted = await request(app).post("/api/materials").send({ subject: "chemistry", text: "Redox\nOIL RIG" });
    expect((await request(app).get(`/api/materials/${pasted.body.material.id}/text`)).body.text).toBe("Redox\nOIL RIG");

    const file = await request(app).post("/api/materials").field("subject", "maths").attach("file", Buffer.from("# Größen\n"), "notes.md");
    expect((await request(app).get(`/api/materials/${file.body.material.id}/text`)).body.text).toBe("# Größen\n");

    expect((await request(app).get(`/api/materials/${await addPdf()}/text`)).status).toBe(404);
  });
});

describe("folders for the student's own notes", () => {
  const addFolder = async (name: string) => (await request(app).post("/api/folders").send({ name })).body.folder.id as string;
  const addNotes = async (body: Record<string, unknown> = {}) =>
    (await request(app).post("/api/materials").send({ text: "Vectors\nmagnitude and direction", ...body })).body.material;

  it("makes, lists and renames a folder, trimming the name", async () => {
    const made = await request(app).post("/api/folders").send({ name: "  Physics class  " });
    expect(made.status).toBe(201);
    expect(made.body.folder.name).toBe("Physics class");

    const renamed = await request(app).patch(`/api/folders/${made.body.folder.id}`).send({ name: "Year 12 physics" });
    expect(renamed.body.folder.name).toBe("Year 12 physics");
    expect((await request(app).get("/api/folders")).body.folders.map((f: { name: string }) => f.name)).toEqual(["Year 12 physics"]);
  });

  it("refuses a folder with no name or a very long one, in the student's language", async () => {
    expect((await request(app).post("/api/folders").send({ name: "   " })).status).toBe(400);
    const german = await request(app).post("/api/folders").set("x-tilearn-language", "de").send({ name: "x".repeat(61) });
    expect(german.status).toBe(400);
    expect(german.body.error).toContain("Ordner");
    expect((await request(app).get("/api/folders")).body.folders).toEqual([]);
  });

  it("puts notes added while a folder is open straight into it", async () => {
    const folderId = await addFolder("Chemistry");
    expect((await addNotes({ folderId })).folderId).toBe(folderId);

    const upload = await request(app).post("/api/materials").field("folderId", folderId).attach("file", PDF, "worksheet.pdf");
    expect(upload.body.material.folderId).toBe(folderId);
  });

  it("refuses to add into a folder that's gone, or to file a subject's material in one", async () => {
    const gone = await request(app).post("/api/materials").send({ text: "x", folderId: "00000000-0000-4000-8000-000000000000" });
    expect(gone.status).toBe(404);
    const folderId = await addFolder("Maths");
    expect((await request(app).post("/api/materials").send({ subject: "maths", text: "x", folderId })).status).toBe(400);
    expect(await store.list()).toHaveLength(0);
  });

  it("moves a document into a folder and back out", async () => {
    const folderId = await addFolder("Revision");
    const notes = await addNotes();
    expect(notes.folderId).toBeUndefined();

    const moved = await request(app).patch(`/api/materials/${notes.id}`).send({ folderId });
    expect(moved.body.material.folderId).toBe(folderId);
    expect((await store.get(notes.id))?.folderId).toBe(folderId);

    const out = await request(app).patch(`/api/materials/${notes.id}`).send({ folderId: null });
    expect(out.body.material).not.toHaveProperty("folderId");
  });

  it("keeps a document's folder when the student works on it", async () => {
    const folderId = await addFolder("Revision");
    const notes = await addNotes({ folderId });
    const saved = await request(app).put(`/api/materials/${notes.id}/workspace`).send({ version: 1, annotations: [], editedText: null, boards: [] });
    expect(saved.status).toBe(200);
    const after = await store.get(notes.id);
    expect(after?.workspace).toBeDefined();
    expect(after?.folderId).toBe(folderId);
  });

  it("won't file a subject's material, or file into a folder that doesn't exist", async () => {
    const folderId = await addFolder("Revision");
    const subjectMaterial = (await request(app).post("/api/materials").send({ subject: "physics", text: "Forces" })).body.material;
    expect((await request(app).patch(`/api/materials/${subjectMaterial.id}`).send({ folderId })).status).toBe(400);

    const notes = await addNotes();
    const missing = await request(app).patch(`/api/materials/${notes.id}`).send({ folderId: "00000000-0000-4000-8000-000000000000" });
    expect(missing.status).toBe(404);
  });

  it("deletes a folder but keeps every document that was in it", async () => {
    const folderId = await addFolder("Old class");
    const inside = await addNotes({ folderId });
    const elsewhere = await addNotes({ folderId: await addFolder("Keep") });

    expect((await request(app).delete(`/api/folders/${folderId}`)).status).toBe(204);
    expect((await request(app).get("/api/folders")).body.folders.map((f: { name: string }) => f.name)).toEqual(["Keep"]);

    const kept = await store.get(inside.id);
    expect(kept).not.toBeNull();
    expect(kept).not.toHaveProperty("folderId");
    expect((await store.get(elsewhere.id))?.folderId).toBe(elsewhere.folderId);
    expect((await request(app).delete(`/api/folders/${folderId}`)).status).toBe(404);
  });
});
