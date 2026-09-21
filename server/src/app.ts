import express, { type ErrorRequestHandler } from "express";
import multer from "multer";
import {
  SUBJECTS,
  ACCEPTED_EXTENSIONS,
  StudyOptionsSchema,
  isStudyKind,
  isSubjectId,
  type Language,
  type MaterialSource,
} from "@tilearn/shared";
import { findFormula } from "@tilearn/shared/formulas";
import { config } from "./config.js";
import { GenerationError, type Generator } from "./generate.js";
import { languageOf, messagesFor } from "./messages.js";
import type { MaterialStore } from "./store.js";
import { checkUpload } from "./uploads.js";

export function createApp({ store, generator }: { store: MaterialStore; generator: Generator }) {
  const app = express();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.maxUploadBytes, files: 1 },
    // Multer's default reads filenames as latin1, but browsers send UTF-8, so
    // "Übung.pdf" would otherwise arrive as "Ã\x9cbung.pdf".
    defParamCharset: "utf8",
  });

  app.use(express.json({ limit: "1mb" }));

  app.get("/api/subjects", (_req, res) => {
    res.json({ subjects: Object.values(SUBJECTS), acceptedExtensions: ACCEPTED_EXTENSIONS });
  });

  app.get("/api/materials", async (req, res) => {
    const subject = isSubjectId(req.query.subject) ? req.query.subject : undefined;
    res.json({ materials: await store.list(subject) });
  });

  // One endpoint for all three ways in: a file, pasted text, or just a topic.
  app.post("/api/materials", upload.single("file"), async (req, res) => {
    const subject = req.body.subject;
    if (!isSubjectId(subject)) {
      res.status(400).json({ error: messagesFor(req).chooseSubject });
      return;
    }
    const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
    const topic = typeof req.body.topic === "string" ? req.body.topic.trim() : "";
    const givenTitle = typeof req.body.title === "string" ? req.body.title.trim().slice(0, 200) : "";

    if (req.file) {
      const fileName = req.file.originalname;
      const checked = checkUpload(fileName, req.file.buffer);
      if (!checked) {
        res.status(415).json({ error: messagesFor(req).unsupportedFile(ACCEPTED_EXTENSIONS.join(", ")) });
        return;
      }
      const source: MaterialSource = { kind: "file", fileName, mediaType: checked.mediaType, bytes: req.file.size };
      const title = givenTitle || fileName.replace(/\.[^.]+$/, "");
      const material = await store.create({ subject, title, source, file: { bytes: req.file.buffer, extension: checked.extension } });
      res.status(201).json({ material });
      return;
    }

    if (text) {
      if (text.length > config.maxPastedCharacters) {
        res.status(413).json({ error: messagesFor(req).tooMuchText });
        return;
      }
      const title = givenTitle || text.split("\n")[0].slice(0, 80);
      const material = await store.create({ subject, title, source: { kind: "text", characters: text.length }, text });
      res.status(201).json({ material });
      return;
    }

    if (topic) {
      const material = await store.create({ subject, title: givenTitle || topic.slice(0, 200), source: { kind: "topic", topic: topic.slice(0, 500) } });
      res.status(201).json({ material });
      return;
    }

    res.status(400).json({ error: messagesFor(req).nothingToLearnFrom });
  });

  app.get("/api/materials/:id", async (req, res) => {
    const material = await store.get(req.params.id);
    if (!material) {
      res.status(404).json({ error: messagesFor(req).materialGone });
      return;
    }
    res.json({ material });
  });

  app.get("/api/materials/:id/file", async (req, res) => {
    const saved = await store.readSource(req.params.id);
    if (!saved?.file || saved.material.source.kind !== "file") {
      res.status(404).json({ error: messagesFor(req).noFile });
      return;
    }
    res.type(saved.material.source.mediaType);
    // Served as a download, never rendered inline, so an uploaded file cannot
    // run anything in the app's own origin.
    res.attachment(saved.material.source.fileName);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(saved.file);
  });

  app.delete("/api/materials/:id", async (req, res) => {
    const deleted = await store.delete(req.params.id);
    res.status(deleted ? 204 : 404).end();
  });

  // A study kind that has not been made yet is a normal state, not an error,
  // so it answers { item: null } rather than a 404 the browser logs in red.
  app.get("/api/materials/:id/study/:kind", async (req, res) => {
    const { id, kind } = req.params;
    if (!isStudyKind(kind) || !(await store.get(id))) {
      res.status(404).json({ error: messagesFor(req).materialGone });
      return;
    }
    res.json({ item: await store.getStudy(id, kind) });
  });

  // Makes (or remakes) a summary, overview, quiz or exam. Each call is a paid
  // Claude request, so the result is saved and later visits read the saved copy.
  app.post("/api/materials/:id/study/:kind", async (req, res) => {
    const { id, kind } = req.params;
    if (!isStudyKind(kind)) {
      res.status(404).json({ error: messagesFor(req).unknownStudyType });
      return;
    }
    const options = StudyOptionsSchema.safeParse(req.body ?? {});
    if (!options.success) {
      res.status(400).json({ error: messagesFor(req).unavailableSettings });
      return;
    }
    const source = await store.readSource(id);
    if (!source) {
      res.status(404).json({ error: messagesFor(req).materialGone });
      return;
    }
    const content = await generator.generate(kind, source, options.data);
    const item = { kind, options: options.data, generatedAt: new Date().toISOString(), content };
    const material = await store.saveStudy(id, item);
    res.status(201).json({ item, material });
  });

  // A formula sheet explanation. It hangs off the sheet, not off a material, so
  // it is addressed by where the formula sits on the sheet, in the ENGLISH name
  // the German sheet is keyed by too. Anything not on the sheet is a 404: a
  // formula nobody has checked by hand never gets explained.
  function onSheet(params: { subject: string; topic: string; formula: string }, language: Language) {
    const { subject, topic, formula } = params;
    if (!isSubjectId(subject)) return null;
    const found = findFormula(subject, topic, formula, language);
    return found && { ...found, key: { subject, topicId: topic, formula, language } };
  }

  app.get("/api/formulas/:subject/:topic/:formula", async (req, res) => {
    const found = onSheet(req.params, languageOf(req));
    if (!found) {
      res.status(404).json({ error: messagesFor(req).formulaGone });
      return;
    }
    res.json({ item: await store.getExplanation(found.key) });
  });

  // Writing one is a paid Claude request, so it is saved and shared: the first
  // student to ask pays for it and everyone after that reads the saved copy.
  // A formula on the sheet never changes, so there is nothing to remake — an
  // ask for one that already exists answers with it rather than spending again.
  app.post("/api/formulas/:subject/:topic/:formula", async (req, res) => {
    const found = onSheet(req.params, languageOf(req));
    if (!found) {
      res.status(404).json({ error: messagesFor(req).formulaGone });
      return;
    }
    const saved = await store.getExplanation(found.key);
    if (saved) {
      res.json({ item: saved });
      return;
    }
    const content = await generator.explain({
      subject: found.key.subject,
      language: found.key.language,
      topic: found.topic,
      formula: found.formula,
    });
    const item = { ...found.key, generatedAt: new Date().toISOString(), content };
    await store.saveExplanation(item);
    res.status(201).json({ item });
  });

  const handleErrors: ErrorRequestHandler = (error, req, res, _next) => {
    const messages = messagesFor(req);
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ error: messages.fileTooBig(config.maxUploadBytes / 1024 / 1024) });
      return;
    }
    if (error instanceof GenerationError) {
      res.status(error.status).json({ error: messages.generation[error.problem] });
      return;
    }
    console.error(error);
    res.status(500).json({ error: messages.serverError });
  };
  app.use(handleErrors);

  return app;
}
