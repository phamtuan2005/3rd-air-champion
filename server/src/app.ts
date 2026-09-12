import express, { type ErrorRequestHandler } from "express";
import multer from "multer";
import {
  SUBJECTS,
  ACCEPTED_EXTENSIONS,
  StudyOptionsSchema,
  isStudyKind,
  isSubjectId,
  type MaterialSource,
} from "@tilearn/shared";
import { config } from "./config.js";
import { GenerationError, type Generator } from "./generate.js";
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
      res.status(400).json({ error: "Choose maths, physics or chemistry." });
      return;
    }
    const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
    const topic = typeof req.body.topic === "string" ? req.body.topic.trim() : "";
    const givenTitle = typeof req.body.title === "string" ? req.body.title.trim().slice(0, 200) : "";

    if (req.file) {
      const fileName = req.file.originalname;
      const checked = checkUpload(fileName, req.file.buffer);
      if (!checked) {
        res.status(415).json({ error: `TiLearn reads ${ACCEPTED_EXTENSIONS.join(", ")} files. Export other formats to PDF first.` });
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
        res.status(413).json({ error: "That is more text than one material can hold. Split it into chapters." });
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

    res.status(400).json({ error: "Add a file, paste some notes, or name a topic." });
  });

  app.get("/api/materials/:id", async (req, res) => {
    const material = await store.get(req.params.id);
    if (!material) {
      res.status(404).json({ error: "This material no longer exists." });
      return;
    }
    res.json({ material });
  });

  app.get("/api/materials/:id/file", async (req, res) => {
    const saved = await store.readSource(req.params.id);
    if (!saved?.file || saved.material.source.kind !== "file") {
      res.status(404).json({ error: "There is no file for this material." });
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
      res.status(404).json({ error: "This material no longer exists." });
      return;
    }
    res.json({ item: await store.getStudy(id, kind) });
  });

  // Makes (or remakes) a summary, overview, quiz or exam. Each call is a paid
  // Claude request, so the result is saved and later visits read the saved copy.
  app.post("/api/materials/:id/study/:kind", async (req, res) => {
    const { id, kind } = req.params;
    if (!isStudyKind(kind)) {
      res.status(404).json({ error: "Unknown study type." });
      return;
    }
    const options = StudyOptionsSchema.safeParse(req.body ?? {});
    if (!options.success) {
      res.status(400).json({ error: "Those quiz or exam settings are not available." });
      return;
    }
    const source = await store.readSource(id);
    if (!source) {
      res.status(404).json({ error: "This material no longer exists." });
      return;
    }
    const content = await generator.generate(kind, source, options.data);
    const item = { kind, options: options.data, generatedAt: new Date().toISOString(), content };
    const material = await store.saveStudy(id, item);
    res.status(201).json({ item, material });
  });

  const handleErrors: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({ error: `Files up to ${config.maxUploadBytes / 1024 / 1024} MB can be uploaded. Split larger ones into chapters.` });
      return;
    }
    if (error instanceof GenerationError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error(error);
    res.status(500).json({ error: "Something went wrong on the server. Try again." });
  };
  app.use(handleErrors);

  return app;
}
