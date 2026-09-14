import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { StudyContentByKind, StudyKind } from "@tilearn/shared";
import { createApp } from "./app.js";
import { GenerationError, sourceBlocks, type Generator } from "./generate.js";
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

class FakeGenerator implements Generator {
  calls: { kind: StudyKind; options: unknown }[] = [];
  failWith?: Error;
  async generate<K extends StudyKind>(kind: K, _source: unknown, options: unknown): Promise<StudyContentByKind[K]> {
    this.calls.push({ kind, options });
    if (this.failWith) throw this.failWith;
    return quiz as StudyContentByKind[K];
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
    expect(german.body.error).toBe("Wähle Mathematik, Physik oder Chemie.");

    const english = await request(app).post("/api/materials").send({ subject: "biology", topic: "cells" });
    expect(english.body.error).toBe("Choose maths, physics or chemistry.");

    const unknown = await request(app).post("/api/materials").set("x-tilearn-language", "fr").send({ subject: "biology" });
    expect(unknown.body.error).toBe("Choose maths, physics or chemistry.");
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
