import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { isSubjectId, summariseWorkspace, type FormulaExplanationItem, type FormulaKey, type Material, type MaterialSource, type NoteFolder, type SavedWorkspace, type StudyItem, type StudyKind, type SubjectId, type Workspace } from "@tilearn/shared";

// Materials live on disk, one folder each:
//   <dataDir>/materials/<id>/material.json    what it is
//   <dataDir>/materials/<id>/source.<ext>     the upload or pasted text
//   <dataDir>/materials/<id>/<kind>.json      a generated summary, quiz, ...
//   <dataDir>/materials/<id>/workspace.json   the student's own marks and boards
// Plain files keep the first version free of a database to install. Everything
// that touches the disk goes through this class, so swapping in one later
// changes this file and nothing else.

// Ids come back from the browser in URLs. Accepting only the UUIDs we issue
// means an id like "../../somewhere" can never reach path.join.
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Formula explanations live outside the materials, because they belong to the
// hand-written sheet rather than to anybody's upload:
//   <dataDir>/explanations/<subject>/<topic>/<formula>.<language>.json
// Every student shares them, so a formula is explained once per language and
// every later tap on it is free. Topic ids are the ones on the sheet, which
// formulas.test.ts holds to this shape.
const TOPIC_PATTERN = /^[a-z-]+$/;

export interface SavedSource {
  material: Material;
  file?: Buffer;
  text?: string;
}

export class MaterialStore {
  constructor(private readonly dataDir: string) {}

  private dir(id: string): string {
    if (!ID_PATTERN.test(id)) throw new Error("Not a material id");
    return path.join(this.dataDir, "materials", id);
  }

  async list(subject?: SubjectId): Promise<Material[]> {
    const root = path.join(this.dataDir, "materials");
    const ids = await fs.readdir(root).catch(() => [] as string[]);
    const materials = await Promise.all(ids.filter((id) => ID_PATTERN.test(id)).map((id) => this.get(id)));
    return materials
      .filter((m): m is Material => m !== null && (!subject || m.subject === subject))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async get(id: string): Promise<Material | null> {
    if (!ID_PATTERN.test(id)) return null;
    return readJson<Material>(path.join(this.dir(id), "material.json"));
  }

  async create(input: {
    subject: SubjectId | null;
    title: string;
    source: MaterialSource;
    file?: { bytes: Buffer; extension: string };
    text?: string;
    folderId?: string;
  }): Promise<Material> {
    const material: Material = {
      id: randomUUID(),
      subject: input.subject,
      title: input.title,
      source: input.source,
      createdAt: new Date().toISOString(),
      study: {},
      ...(input.folderId ? { folderId: input.folderId } : {}),
    };
    const dir = this.dir(material.id);
    await fs.mkdir(dir, { recursive: true });
    if (input.file) await fs.writeFile(path.join(dir, `source${input.file.extension}`), input.file.bytes);
    if (input.text !== undefined) await fs.writeFile(path.join(dir, "source.txt"), input.text, "utf8");
    await writeJson(path.join(dir, "material.json"), material);
    return material;
  }

  /**
   * A new document of the student's own with the same upload as `id`, as it
   * was uploaded: none of its study items, marks or edits come along. A focus
   * session's attempt is saved onto one of these, so the original, and the
   * marks already on it, stay exactly as they were. Null when there is no
   * document to copy (a topic) or the material has gone.
   */
  async copyUpload(id: string, input: { title: string; folderId?: string }): Promise<Material | null> {
    const material = await this.get(id);
    if (!material || material.source.kind === "topic") return null;
    const dir = this.dir(id);
    const sourceName = (await fs.readdir(dir)).find((n) => n.startsWith("source."));
    if (!sourceName) return null;
    const bytes = await fs.readFile(path.join(dir, sourceName));
    return this.create({
      subject: null,
      title: input.title,
      source: material.source,
      folderId: input.folderId,
      ...(material.source.kind === "text" ? { text: bytes.toString("utf8") } : { file: { bytes, extension: path.extname(sourceName) } }),
    });
  }

  async readSource(id: string): Promise<SavedSource | null> {
    const material = await this.get(id);
    if (!material) return null;
    const dir = this.dir(id);
    if (material.source.kind === "topic") return { material };
    const names = await fs.readdir(dir);
    const sourceName = names.find((n) => n.startsWith("source."));
    if (!sourceName) return null;
    const bytes = await fs.readFile(path.join(dir, sourceName));
    return material.source.kind === "text" ? { material, text: bytes.toString("utf8") } : { material, file: bytes };
  }

  async getStudy(id: string, kind: StudyKind): Promise<StudyItem | null> {
    if (!ID_PATTERN.test(id)) return null;
    return readJson<StudyItem>(path.join(this.dir(id), `${kind}.json`));
  }

  async saveStudy(id: string, item: StudyItem): Promise<Material> {
    const dir = this.dir(id);
    return locked(path.join(dir, "material.json"), async () => {
      const material = await this.get(id);
      if (!material) throw new Error("Material not found");
      await writeJson(path.join(dir, `${item.kind}.json`), item);
      const updated: Material = { ...material, study: { ...material.study, [item.kind]: item.generatedAt } };
      await writeJson(path.join(dir, "material.json"), updated);
      return updated;
    });
  }

  // The student's own marks and boards, in workspace.json next to the upload,
  // so deleting the material takes them with it.
  async getWorkspace(id: string): Promise<SavedWorkspace | null> {
    if (!ID_PATTERN.test(id)) return null;
    return readJson<SavedWorkspace>(path.join(this.dir(id), "workspace.json"));
  }

  async saveWorkspace(id: string, workspace: Workspace): Promise<SavedWorkspace> {
    const dir = this.dir(id);
    return locked(path.join(dir, "material.json"), async () => {
      const material = await this.get(id);
      if (!material) throw new Error("Material not found");
      const saved: SavedWorkspace = { ...workspace, updatedAt: new Date().toISOString() };
      await writeJson(path.join(dir, "workspace.json"), saved);
      // A summary on the material too, like the study timestamps, so the home
      // page's notes box comes from the one list it already loads.
      await writeJson(path.join(dir, "material.json"), { ...material, workspace: summariseWorkspace(workspace, saved.updatedAt) });
      return saved;
    });
  }

  private explanationFile(key: FormulaKey): string {
    if (!isSubjectId(key.subject) || !TOPIC_PATTERN.test(key.topicId)) throw new Error("Not a formula on the sheet");
    // The formula name becomes a file name. The slug keeps the folder readable
    // while the hash of the full name keeps two formulas apart that slugify the
    // same ("Half-life" and "Half life"), and neither can contain a separator.
    const slug = key.formula.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "formula";
    const hash = createHash("sha256").update(key.formula).digest("hex").slice(0, 8);
    return path.join(this.dataDir, "explanations", key.subject, key.topicId, `${slug}-${hash}.${key.language}.json`);
  }

  async getExplanation(key: FormulaKey): Promise<FormulaExplanationItem | null> {
    return readJson<FormulaExplanationItem>(this.explanationFile(key));
  }

  async saveExplanation(item: FormulaExplanationItem): Promise<void> {
    const file = this.explanationFile(item);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await writeJson(file, item);
  }

  async delete(id: string): Promise<boolean> {
    if (!(await this.get(id))) return false;
    await fs.rm(this.dir(id), { recursive: true, force: true });
    return true;
  }

  // The notes box's folders, all in one small file:
  //   <dataDir>/folders.json
  // A document records its own folder in material.json rather than a folder
  // listing its documents, so deleting a document needs no second write and
  // a folder can never point at one that is gone.
  private foldersFile(): string {
    return path.join(this.dataDir, "folders.json");
  }

  async listFolders(): Promise<NoteFolder[]> {
    return (await readJson<NoteFolder[]>(this.foldersFile())) ?? [];
  }

  async getFolder(id: string): Promise<NoteFolder | null> {
    if (!ID_PATTERN.test(id)) return null;
    return (await this.listFolders()).find((f) => f.id === id) ?? null;
  }

  async createFolder(name: string): Promise<NoteFolder> {
    const folder: NoteFolder = { id: randomUUID(), name, createdAt: new Date().toISOString() };
    await fs.mkdir(this.dataDir, { recursive: true });
    await locked(this.foldersFile(), async () => writeJson(this.foldersFile(), [...(await this.listFolders()), folder]));
    return folder;
  }

  async renameFolder(id: string, name: string): Promise<NoteFolder | null> {
    return locked(this.foldersFile(), async () => {
      const folders = await this.listFolders();
      const folder = folders.find((f) => f.id === id);
      if (!folder) return null;
      const renamed = { ...folder, name };
      await writeJson(this.foldersFile(), folders.map((f) => (f.id === id ? renamed : f)));
      return renamed;
    });
  }

  /**
   * Removes the folder but never the documents in it: they go back to being
   * in no folder. A folder is only a label, and deleting a label should not
   * cost a student the work filed under it.
   */
  async deleteFolder(id: string): Promise<boolean> {
    return locked(this.foldersFile(), async () => {
      const folders = await this.listFolders();
      if (!folders.some((f) => f.id === id)) return false;
      for (const material of await this.list()) {
        if (material.folderId === id) await this.moveToFolder(material.id, null);
      }
      await writeJson(this.foldersFile(), folders.filter((f) => f.id !== id));
      return true;
    });
  }

  /** Files a document in a folder, or in none with null. */
  async moveToFolder(id: string, folderId: string | null): Promise<Material> {
    const file = path.join(this.dir(id), "material.json");
    return locked(file, async () => {
      const material = await this.get(id);
      if (!material) throw new Error("Material not found");
      const { folderId: _old, ...rest } = material;
      const moved: Material = folderId ? { ...rest, folderId } : rest;
      await writeJson(file, moved);
      return moved;
    });
  }
}

// Every read-modify-write of one file runs one after another. Each of them
// reads the JSON, changes it and writes it back with awaits in between, so two
// at once (a workspace autosave while the student files the document in a
// folder, or two folders made in quick succession) both read the old file and
// the second write threw away the first one's change. Keyed by the resolved
// path and kept at module level, so two stores on the same folder still queue
// behind each other within one process. Never take a file's lock while
// already holding the same file's lock: it would wait on itself.
const queues = new Map<string, Promise<unknown>>();

async function locked<T>(file: string, work: () => Promise<T>): Promise<T> {
  const key = path.resolve(file);
  const run = (queues.get(key) ?? Promise.resolve()).catch(() => undefined).then(work);
  const tail = run.catch(() => undefined);
  queues.set(key, tail);
  try {
    return await run;
  } finally {
    // Only the last in line clears the entry, so the map does not keep one
    // for every material ever touched.
    if (queues.get(key) === tail) queues.delete(key);
  }
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

// Write to a temporary file and rename it over the old one, so a crash halfway
// through leaves the previous version rather than half a JSON file.
async function writeJson(file: string, value: unknown): Promise<void> {
  const temp = `${file}.${randomUUID()}.tmp`;
  await fs.writeFile(temp, JSON.stringify(value, null, 2), "utf8");
  try {
    await renameWithRetry(temp, file);
  } catch (error) {
    // The old file stays as it was; don't leave a stray .tmp beside it.
    await fs.rm(temp, { force: true }).catch(() => undefined);
    throw error;
  }
}

// On Windows a rename over a file fails with EPERM, EBUSY or EACCES while
// something else has it open for a moment: a virus scanner, the search indexer
// or a sync client looking at the file that was just written. They let go
// within milliseconds, so a few short retries save the student's change
// instead of answering with a server error.
const RENAME_RETRIES = 5;
const BUSY_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);

async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (attempt >= RENAME_RETRIES || !code || !BUSY_CODES.has(code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
}
