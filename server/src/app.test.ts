import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FormulaExplanation, StudyContentByKind, StudyKind } from "@tilearn/shared";
import { createApp } from "./app.js";
import { GenerationError, sourceBlocks, type ExplainRequest, type Generator } from "./generate.js";
import { MoleculeNames, type Fetch } from "./molecules.js";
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
  /** While set, a generation waits for it, like a real one taking minutes. */
  holdUntil?: Promise<void>;
  async generate<K extends StudyKind>(kind: K, _source: unknown, options: unknown): Promise<StudyContentByKind[K]> {
    this.calls.push({ kind, options });
    await this.holdUntil;
    if (this.failWith) throw this.failWith;
    return quiz as StudyContentByKind[K];
  }
  async explain(request: ExplainRequest): Promise<FormulaExplanation> {
    this.explained.push(request);
    await this.holdUntil;
    if (this.failWith) throw this.failWith;
    return explanation;
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Holds the generator until release() is called, and waits until it is first asked. */
function holdGenerator(generator: FakeGenerator) {
  let release!: () => void;
  generator.holdUntil = new Promise((resolve) => (release = resolve));
  const asked = async (count: () => number) => {
    for (let i = 0; i < 200 && count() === 0; i++) await pause(5);
  };
  return { release, asked };
}

/**
 * Stands in for OPSIN and PubChem: the names each knows, and every URL asked.
 * `down` makes every request fail as if the internet were gone.
 */
class FakeNameServices {
  asked: string[] = [];
  down = false;
  opsin = new Map<string, string>([
    ["propan-2-ol", "CC(C)O"],
    ["ethanoic acid", "CC(=O)O"],
  ]);
  pubchem = new Map<string, { SMILES: string; IUPACName: string }>([["aspirin", { SMILES: "CC(=O)OC1=CC=CC=C1C(=O)O", IUPACName: "2-acetyloxybenzoic acid" }]]);
  fetch: Fetch = async (url) => {
    this.asked.push(url);
    if (this.down) throw new TypeError("fetch failed");
    const answer = (ok: boolean, text: string) => ({ ok, status: ok ? 200 : 404, text: async () => text });
    const opsin = url.match(/\/opsin\/ws\/(.+)\.smi$/);
    if (opsin) {
      const smiles = this.opsin.get(decodeURIComponent(opsin[1]));
      return smiles ? answer(true, smiles) : answer(false, "OPSIN has failed to process the following request");
    }
    const pubchem = url.match(/\/compound\/name\/([^/]+)\//);
    const found = pubchem && this.pubchem.get(decodeURIComponent(pubchem[1]));
    return found ? answer(true, JSON.stringify({ PropertyTable: { Properties: [found] } })) : answer(false, "{}");
  };
}

let dataDir: string;
let store: MaterialStore;
let generator: FakeGenerator;
let names: FakeNameServices;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "tilearn-"));
  store = new MaterialStore(dataDir);
  generator = new FakeGenerator();
  names = new FakeNameServices();
  app = createApp({ store, generator, molecules: new MoleculeNames(dataDir, names.fetch) });
});

describe("drawing a molecule from its name", () => {
  it("reads an IUPAC name with OPSIN, and asks only once per name", async () => {
    const first = await request(app).post("/api/molecules").send({ name: " propan-2-ol " });
    expect(first.status).toBe(200);
    expect(first.body.molecule).toEqual({ smiles: "CC(C)O", source: "opsin", readAs: null });
    const again = await request(app).post("/api/molecules").send({ name: "propan-2-ol" });
    expect(again.body.molecule.smiles).toBe("CC(C)O");
    expect(names.asked).toHaveLength(1);
  });

  it("reads a German name in English, and says what it read it as", async () => {
    const res = await request(app).post("/api/molecules").send({ name: "Ethansäure" });
    expect(res.status).toBe(200);
    expect(res.body.molecule).toEqual({ smiles: "CC(=O)O", source: "opsin", readAs: "ethanoic acid" });
  });

  it("finds a common name on PubChem and passes on its IUPAC name", async () => {
    const res = await request(app).post("/api/molecules").send({ name: "aspirin" });
    expect(res.body.molecule).toEqual({ smiles: "CC(=O)OC1=CC=CC=C1C(=O)O", source: "pubchem", readAs: "2-acetyloxybenzoic acid" });
  });

  it("says plainly when a name can't be read, rather than drawing a guess", async () => {
    const res = await request(app).post("/api/molecules").set("x-tilearn-language", "en").send({ name: "propan-7-ol" });
    expect(res.status).toBe(404);
    expect(res.body.error).toContain("propan-7-ol");
  });

  it("tells the student to try again later when neither service answers, and saves nothing", async () => {
    names.down = true;
    const res = await request(app).post("/api/molecules").send({ name: "propan-2-ol" });
    expect(res.status).toBe(503);
    names.down = false;
    expect((await request(app).post("/api/molecules").send({ name: "propan-2-ol" })).status).toBe(200);
  });

  it("turns away an empty or overlong name without asking anyone", async () => {
    expect((await request(app).post("/api/molecules").send({ name: "  " })).status).toBe(400);
    expect((await request(app).post("/api/molecules").send({ name: "x".repeat(301) })).status).toBe(400);
    expect(names.asked).toHaveLength(0);
  });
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

  // Express 5 leaves the body undefined when nothing at all is sent, which
  // used to crash the route with a server error.
  it("says what to add when a request sends nothing at all", async () => {
    const res = await request(app).post("/api/materials");
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Add a file/);
  });

  it("cuts a title taken from a very long file name like a typed one", async () => {
    const res = await request(app).post("/api/materials").field("subject", "physics").attach("file", PDF, `${"a".repeat(240)}.pdf`);
    expect(res.status).toBe(201);
    expect(res.body.material.title).toHaveLength(200);
  });

  // ∫ is 3 bytes of UTF-8, so these notes are well inside the character limit
  // but past the 1 MB the JSON parser used to stop at.
  it("takes pasted notes full of symbols up to the character limit", async () => {
    const res = await request(app).post("/api/materials").send({ subject: "maths", text: `Integrals\n${"∫".repeat(390_000)}` });
    expect(res.status).toBe(201);
  });

  it("says pasted notes are too long, not that a workspace is too big", async () => {
    const res = await request(app)
      .post("/api/materials")
      .set("x-tilearn-language", "de")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ subject: "maths", text: "∫".repeat(700_000) }));
    expect(res.status).toBe(413);
    expect(res.body.error).toMatch(/zu viel Text/);
  });

  it("answers a broken request with what to do, not a server error", async () => {
    const broken = await request(app).post("/api/materials").set("Content-Type", "application/json").send('{"subject": "maths",');
    expect(broken.status).toBe(400);
    expect(broken.body.error).toMatch(/Reload the page/);

    const twoFiles = await request(app).post("/api/materials").field("subject", "maths").attach("file", PDF, "a.pdf").attach("file", PDF, "b.pdf");
    expect(twoFiles.status).toBe(400);
    expect(twoFiles.body.error).toMatch(/one file at a time/);
    expect(await store.list()).toHaveLength(0);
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

  // A double click, a second tab or a reload while it is being written used
  // to pay for the same quiz twice.
  it("pays once when the same thing is asked for again while it is being written", async () => {
    const id = await addTopic();
    const { release, asked } = holdGenerator(generator);
    const first = request(app).post(`/api/materials/${id}/study/quiz`).send({}).then((r) => r);
    await asked(() => generator.calls.length);

    const meanwhile = await request(app).get(`/api/materials/${id}/study/quiz`);
    expect(meanwhile.body).toEqual({ item: null, making: true });

    const second = request(app).post(`/api/materials/${id}/study/quiz`).send({}).then((r) => r);
    await pause(100);
    release();
    const [a, b] = await Promise.all([first, second]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(b.body.item.generatedAt).toBe(a.body.item.generatedAt);
    expect(generator.calls).toHaveLength(1);
    expect((await request(app).get(`/api/materials/${id}/study/quiz`)).body.making).toBe(false);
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

  it("pays once when two students tap the same formula at the same moment", async () => {
    const { release, asked } = holdGenerator(generator);
    const first = request(app).post(url).then((r) => r);
    await asked(() => generator.explained.length);
    const second = request(app).post(url).then((r) => r);
    await pause(100);
    release();
    const [a, b] = await Promise.all([first, second]);
    expect(b.body.item).toEqual(a.body.item);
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

  it("saves a focus session's attempt as a new copy, leaving the original and its marks alone", async () => {
    const id = await addPdf();
    await request(app).put(`/api/materials/${id}/workspace`).send(workspace);
    const attempt = { version: 1, annotations: [{ id: "a1", kind: "pen", page: 0, colour: "blue", width: 0.004, points: [0.3, 0.3, 0.4, 0.4] }], editedText: null, boards: [] };

    const res = await request(app).post(`/api/materials/${id}/attempts`).send({ title: "forces – focus attempt", workspace: attempt });
    expect(res.status).toBe(201);
    const copy = res.body.material;
    expect(copy).toMatchObject({ subject: null, title: "forces – focus attempt", source: { kind: "file", fileName: "forces.pdf" }, study: {} });
    expect(copy.id).not.toBe(id);
    // The same upload, byte for byte, with only the session's marks on it.
    expect((await request(app).get(`/api/materials/${copy.id}/file`)).body).toEqual((await request(app).get(`/api/materials/${id}/file`)).body);
    expect((await request(app).get(`/api/materials/${copy.id}/workspace`)).body.workspace.annotations.map((a: { id: string }) => a.id)).toEqual(["a1"]);
    // The original keeps the marks it had, untouched.
    expect((await request(app).get(`/api/materials/${id}/workspace`)).body.workspace.annotations.map((a: { id: string }) => a.id)).toEqual(["s1", "n1"]);
  });

  it("copies pasted notes as they were pasted, and refuses a topic, which has no document", async () => {
    const notes = (await request(app).post("/api/materials").send({ text: "Newton's second law\nF = ma" })).body.material;
    const empty = { version: 1, annotations: [], editedText: "Newton's second law\nF = ma, answered", boards: [] };
    const copy = (await request(app).post(`/api/materials/${notes.id}/attempts`).send({ title: "", workspace: empty })).body.material;
    expect(copy.title).toBe(notes.title);
    expect((await request(app).get(`/api/materials/${copy.id}/text`)).body.text).toBe("Newton's second law\nF = ma");

    const topic = (await request(app).post("/api/materials").send({ subject: "physics", topic: "Momentum" })).body.material;
    const refused = await request(app).post(`/api/materials/${topic.id}/attempts`).set("x-tilearn-language", "de").send({ workspace: empty });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toMatch(/kein Dokument/);
    expect((await request(app).post(`/api/materials/${notes.id}/attempts`).send({ workspace: { nope: true } })).status).toBe(400);
  });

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

  // A colour from the wheel or the hex box is stored as the student chose it,
  // but only as #rrggbb: the field must not become a way to save any text.
  it("keeps a student's own colour, and refuses anything that is not one", async () => {
    const id = await addPdf();
    const own = { ...workspace.annotations[0], colour: "#e8448f" };
    const node = { ...workspace.boards[0].nodes![0], colour: "#00897b" };
    const boards = [{ ...workspace.boards[0], nodes: [node, workspace.boards[0].nodes![1]] }, workspace.boards[1]];

    const saved = await request(app).put(`/api/materials/${id}/workspace`).send({ ...workspace, annotations: [own], boards });
    expect(saved.status).toBe(200);
    const read = (await request(app).get(`/api/materials/${id}/workspace`)).body.workspace;
    expect(read.annotations[0].colour).toBe("#e8448f");
    expect(read.boards[0].nodes[0].colour).toBe("#00897b");

    for (const colour of ["#E8448F", "#f80", "e8448f", "url(evil)", "magenta"]) {
      const res = await request(app).put(`/api/materials/${id}/workspace`).send({ ...workspace, annotations: [{ ...own, colour }] });
      expect(res.status).toBe(400);
    }
  });

  // Saved as the functions typed, so it can be opened and changed later.
  it("keeps a graph as the functions the student typed", async () => {
    const id = await addPdf();
    const graph = {
      id: "g1", kind: "graph", page: 0, colour: "ink", x: 0.1, y: 0.2, width: 0.5, height: 0.35,
      functions: [{ expression: "y = x^2 - 3x + 1", colour: "blue" }, { expression: "sin x", colour: "#e8448f" }],
      xMin: -5, xMax: 5, yMin: null, yMax: null, grid: true,
    };
    const saved = await request(app).put(`/api/materials/${id}/workspace`).send({ ...workspace, annotations: [graph] });
    expect(saved.status).toBe(200);
    expect((await request(app).get(`/api/materials/${id}/workspace`)).body.workspace.annotations).toEqual([graph]);

    const tooMany = { ...graph, functions: Array(5).fill(graph.functions[0]) };
    expect((await request(app).put(`/api/materials/${id}/workspace`).send({ ...workspace, annotations: [tooMany] })).status).toBe(400);
  });

  // The graph draws Auto unless both ends are numbers, while its settings
  // would show a blank box for the missing one.
  it("treats a graph with only one end of its y range as Auto", async () => {
    const id = await addPdf();
    const graph = {
      id: "g1", kind: "graph", page: 0, colour: "ink", x: 0.1, y: 0.2, width: 0.5, height: 0.35,
      functions: [{ expression: "y = x", colour: "blue" }], xMin: -5, xMax: 5, yMin: -2, yMax: null, grid: true,
    };
    const saved = await request(app).put(`/api/materials/${id}/workspace`).send({ ...workspace, annotations: [graph, { ...graph, id: "g2", yMax: 4 }] });
    expect(saved.status).toBe(200);
    expect(saved.body.workspace.annotations[0]).toMatchObject({ yMin: null, yMax: null });
    expect(saved.body.workspace.annotations[1]).toMatchObject({ yMin: -2, yMax: 4 });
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
    expect((await request(app).get("/api/materials")).body.materials[0].workspace).toMatchObject({ texts: 1, marks: 0, notes: 0, tables: 0, graphs: 0 });
    // A size outside what the app offers is not stored.
    const tiny = await request(app).put(`/api/materials/${id}/workspace`).send({ ...workspace, annotations: [{ ...text, size: 0 }] });
    expect(tiny.status).toBe(400);
  });

  it("keeps a table drawn on a page, evening out a row a broken save left short", async () => {
    const id = await addPdf();
    const table = { id: "tb1", kind: "table", page: 0, colour: "ink", x: 0.1, y: 0.3, width: 0.5, size: 0.022, rows: [["$v$", "$t$"], ["3"]] };
    const saved = await request(app).put(`/api/materials/${id}/workspace`).send({ ...workspace, annotations: [table] });
    expect(saved.status).toBe(200);
    expect(saved.body.workspace.annotations[0].rows).toEqual([["$v$", "$t$"], ["3", ""]]);
    const noRows = await request(app).put(`/api/materials/${id}/workspace`).send({ ...workspace, annotations: [{ ...table, rows: [] }] });
    expect(noRows.status).toBe(400);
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

  // Each of these reads a file, changes it and writes it back. Run at once,
  // both used to read the old file and the second write lost the first change.
  it("keeps both changes when a document is filed while its workspace saves", async () => {
    const folderId = await addFolder("Revision");
    const notes = await addNotes();
    await Promise.all([
      store.moveToFolder(notes.id, folderId),
      store.saveWorkspace(notes.id, { version: 1, annotations: [], editedText: "changed", boards: [] }),
    ]);
    const after = await store.get(notes.id);
    expect(after?.folderId).toBe(folderId);
    expect(after?.workspace?.edited).toBe(true);
  });

  it("keeps both folders when two are made at once", async () => {
    await Promise.all([store.createFolder("Maths"), store.createFolder("Physics")]);
    expect((await store.listFolders()).map((f) => f.name).sort()).toEqual(["Maths", "Physics"]);
  });
});
