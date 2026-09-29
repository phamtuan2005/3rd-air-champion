import express, { type ErrorRequestHandler } from "express";
import multer from "multer";
import {
  SUBJECTS,
  ACCEPTED_EXTENSIONS,
  MAX_FOLDER_NAME,
  StudyOptionsSchema,
  WorkspaceSchema,
  isStudyKind,
  tidyWorkspace,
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

  // A student's workspace: their marks on the document and the boards they
  // built beside it. Registered before the app-wide JSON parser because a
  // heavily inked PDF runs past that parser's 1 MB, and the whole workspace is
  // sent on every save.
  app.get("/api/materials/:id/workspace", async (req, res) => {
    if (!(await store.get(req.params.id))) {
      res.status(404).json({ error: messagesFor(req).materialGone });
      return;
    }
    res.json({ workspace: await store.getWorkspace(req.params.id) });
  });

  app.put("/api/materials/:id/workspace", express.json({ limit: config.maxWorkspaceBytes }), async (req, res) => {
    const parsed = WorkspaceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: messagesFor(req).workspaceUnreadable });
      return;
    }
    if (!(await store.get(req.params.id))) {
      res.status(404).json({ error: messagesFor(req).materialGone });
      return;
    }
    res.json({ workspace: await store.saveWorkspace(req.params.id, tidyWorkspace(parsed.data)) });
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
  // A file or pasted notes can come with no subject at all: that is a
  // student's own document from the home page's notes box. A named subject
  // must still be a real one, and a bare topic needs one, because a topic is
  // nothing but a subject's worth of study material to write.
  app.post("/api/materials", upload.single("file"), async (req, res) => {
    const given = req.body.subject;
    const subject = given === undefined || given === "" ? null : given;
    if (subject !== null && !isSubjectId(subject)) {
      res.status(400).json({ error: messagesFor(req).chooseSubject });
      return;
    }
    const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
    const topic = typeof req.body.topic === "string" ? req.body.topic.trim() : "";
    const givenTitle = typeof req.body.title === "string" ? req.body.title.trim().slice(0, 200) : "";
    // Added while a folder was open in the notes box, so it lands in there.
    const folderId = typeof req.body.folderId === "string" && req.body.folderId ? req.body.folderId : undefined;
    if (folderId) {
      if (subject !== null) {
        res.status(400).json({ error: messagesFor(req).foldersForNotes });
        return;
      }
      if (!(await store.getFolder(folderId))) {
        res.status(404).json({ error: messagesFor(req).folderGone });
        return;
      }
    }

    if (req.file) {
      const fileName = req.file.originalname;
      const checked = checkUpload(fileName, req.file.buffer);
      if (!checked) {
        res.status(415).json({ error: messagesFor(req).unsupportedFile(ACCEPTED_EXTENSIONS.join(", ")) });
        return;
      }
      const source: MaterialSource = { kind: "file", fileName, mediaType: checked.mediaType, bytes: req.file.size };
      const title = givenTitle || fileName.replace(/\.[^.]+$/, "");
      const material = await store.create({ subject, title, source, file: { bytes: req.file.buffer, extension: checked.extension }, folderId });
      res.status(201).json({ material });
      return;
    }

    if (text) {
      if (text.length > config.maxPastedCharacters) {
        res.status(413).json({ error: messagesFor(req).tooMuchText });
        return;
      }
      const title = givenTitle || text.split("\n")[0].slice(0, 80);
      const material = await store.create({ subject, title, source: { kind: "text", characters: text.length }, text, folderId });
      res.status(201).json({ material });
      return;
    }

    if (topic) {
      if (subject === null) {
        res.status(400).json({ error: messagesFor(req).chooseSubject });
        return;
      }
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

  // The words of pasted notes or an uploaded .txt/.md, for the workspace to
  // show and let the student edit. As JSON rather than through /file, so the
  // page never has to guess an encoding.
  app.get("/api/materials/:id/text", async (req, res) => {
    const saved = await store.readSource(req.params.id);
    const source = saved?.material.source;
    const text =
      saved?.text ?? (source?.kind === "file" && source.mediaType === "text/plain" ? saved?.file?.toString("utf8") : undefined);
    if (text === undefined) {
      res.status(404).json({ error: messagesFor(req).noFile });
      return;
    }
    res.json({ text });
  });

  // Files one of the student's own documents in a folder, or in none with
  // { folderId: null }. Subject materials are refused: they are already
  // grouped by their subject, and the subject pages never show folders.
  app.patch("/api/materials/:id", async (req, res) => {
    const material = await store.get(req.params.id);
    if (!material) {
      res.status(404).json({ error: messagesFor(req).materialGone });
      return;
    }
    const folderId: unknown = req.body?.folderId;
    if (folderId !== null && typeof folderId !== "string") {
      res.status(400).json({ error: messagesFor(req).folderGone });
      return;
    }
    if (material.subject !== null) {
      res.status(400).json({ error: messagesFor(req).foldersForNotes });
      return;
    }
    if (folderId !== null && !(await store.getFolder(folderId))) {
      res.status(404).json({ error: messagesFor(req).folderGone });
      return;
    }
    res.json({ material: await store.moveToFolder(material.id, folderId) });
  });

  app.delete("/api/materials/:id", async (req, res) => {
    const deleted = await store.delete(req.params.id);
    res.status(deleted ? 204 : 404).end();
  });

  // The notes box's folders. A name is trimmed and must have something left;
  // two folders may share a name, as they can on any computer's desktop.
  function folderName(value: unknown): string | null {
    const name = typeof value === "string" ? value.trim() : "";
    return name && name.length <= MAX_FOLDER_NAME ? name : null;
  }

  app.get("/api/folders", async (_req, res) => {
    res.json({ folders: await store.listFolders() });
  });

  app.post("/api/folders", async (req, res) => {
    const name = folderName(req.body?.name);
    if (!name) {
      res.status(400).json({ error: messagesFor(req).folderName(MAX_FOLDER_NAME) });
      return;
    }
    res.status(201).json({ folder: await store.createFolder(name) });
  });

  app.patch("/api/folders/:id", async (req, res) => {
    const name = folderName(req.body?.name);
    if (!name) {
      res.status(400).json({ error: messagesFor(req).folderName(MAX_FOLDER_NAME) });
      return;
    }
    const folder = await store.renameFolder(req.params.id, name);
    if (!folder) {
      res.status(404).json({ error: messagesFor(req).folderGone });
      return;
    }
    res.json({ folder });
  });

  // The documents inside are kept and come out of the folder (see the store).
  app.delete("/api/folders/:id", async (req, res) => {
    const deleted = await store.deleteFolder(req.params.id);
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
    // Checked before spending anything: the page never offers it, so this is
    // an old link or a hand-made request.
    if (source.material.subject === null) {
      res.status(400).json({ error: messagesFor(req).notesOnly });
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
    // body-parser's own error for a JSON body over its limit.
    if ((error as { type?: string }).type === "entity.too.large") {
      res.status(413).json({ error: messages.workspaceTooBig });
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
