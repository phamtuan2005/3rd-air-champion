import { ACCEPTED_EXTENSIONS, BOARD_KINDS, MAX_FOLDER_NAME, MAX_PASTED_CHARACTERS, MAX_UPLOAD_BYTES, type Material, type NoteFolder } from "@tilearn/shared";
import { Folder, FolderPlus, Pencil, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useLanguage } from "../i18n";
import { BOARD_ICONS, ICON_STROKE, MARK_UP_ICON, WORKSPACE_ICON } from "../icons";
import { formatBytes } from "../labels";
import {
  defaultNotesMaterial,
  describeNotes,
  folderOrder,
  inView,
  notesOrder,
  openingView,
  readFolderView,
  rememberFolderView,
  workspaceLink,
  type FolderView,
  type StartAction,
} from "../notes";

type Update<T> = (change: (all: T[] | null) => T[] | null) => void;

/**
 * The student's own documents, whatever class they are from or none: upload
 * or paste one, then mark it up or start a mind map, flow diagram or
 * flashcard deck for it. These have no subject, so they live here rather than
 * on a subject page, and get a workspace but no summary or quiz. Folders
 * group them however the student likes; a document is in one folder or none.
 */
export function NotesBox({
  documents,
  folders,
  onChange,
  onFoldersChange,
}: {
  documents: Material[] | null;
  folders: NoteFolder[] | null;
  onChange: Update<Material>;
  onFoldersChange: Update<NoteFolder>;
}) {
  const { t, date } = useLanguage();
  const navigate = useNavigate();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [picked, setPicked] = useState<FolderView | null>(null);
  // Naming a new folder, or renaming the open one, in the same small form.
  const [naming, setNaming] = useState<"new" | "rename" | null>(null);
  const [folderName, setFolderName] = useState("");
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const size = (bytes: number) => formatBytes(bytes, t.locale);
  const [search, setSearch] = useSearchParams();
  const asked = search.get("folder");
  const loaded = documents !== null && folders !== null;
  const boxRef = useRef<HTMLElement>(null);

  // The Notes menu in the top bar links here with ?folder=<id> (or "all"):
  // open that folder and bring the box into view, then drop the parameter so
  // a reload or a later tab click is not overruled by it. Waits for the lists,
  // because the box is not on the page until they arrive.
  useEffect(() => {
    if (!asked || !loaded) return;
    setPicked(asked);
    rememberFolderView(asked);
    setChosenId(null);
    setNaming(null);
    boxRef.current?.scrollIntoView({ block: "start" });
    setSearch((params) => {
      params.delete("folder");
      return params;
    }, { replace: true });
  }, [asked, loaded, setSearch]);

  if (!documents || !folders) return null;

  const view = openingView(picked ?? readFolderView(), folders);
  const openFolder = folders.find((f) => f.id === view) ?? null;
  const shown = inView(documents, view);
  const ordered = notesOrder(shown);
  const chosen = shown.find((m) => m.id === chosenId) ?? defaultNotesMaterial(shown);
  const HeadIcon = WORKSPACE_ICON;
  const tiles: { action: StartAction; Icon: typeof MARK_UP_ICON; title: string; text: string }[] = [
    { action: "markup", Icon: MARK_UP_ICON, title: t.notes.markUp, text: t.notes.markUpText },
    ...BOARD_KINDS.map((kind) => ({ action: kind, Icon: BOARD_ICONS[kind], title: t.workspace.kinds[kind], text: t.workspace.kindBlurbs[kind] })),
  ];

  function show(next: FolderView) {
    setPicked(next);
    rememberFolderView(next);
    setChosenId(null);
    setNaming(null);
    setError(null);
  }

  // Straight into its workspace: the document is only here to be worked on.
  async function add(making: () => Promise<Material>) {
    setBusy(true);
    setError(null);
    try {
      const material = await making();
      navigate(workspaceLink(material, "markup"));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  function pickFile(file: File | null) {
    if (!file) return;
    // Checked here too, so nobody waits for 30 MB to upload only to be told no.
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(t.add.fileTooBig(size(file.size), size(MAX_UPLOAD_BYTES)));
      return;
    }
    void add(() => api.addDocument(file, openFolder?.id));
  }

  function paste(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || text.length > MAX_PASTED_CHARACTERS) return;
    void add(() => api.addNotes(text, title, openFolder?.id));
  }

  async function remove(material: Material) {
    if (!confirm(t.notes.confirmDelete(material.title))) return;
    try {
      await api.deleteMaterial(material.id);
      onChange((all) => all && all.filter((m) => m.id !== material.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function saveFolder(event: FormEvent) {
    event.preventDefault();
    const name = folderName.trim();
    if (!name) return;
    setError(null);
    try {
      if (naming === "rename" && openFolder) {
        const renamed = await api.renameFolder(openFolder.id, name);
        onFoldersChange((all) => all && all.map((f) => (f.id === renamed.id ? renamed : f)));
        setNaming(null);
      } else {
        const made = await api.addFolder(name);
        onFoldersChange((all) => all && [...all, made]);
        // Opened straight away, so what the student uploads next goes in it.
        show(made.id);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function removeFolder(folder: NoteFolder) {
    const count = inView(documents ?? [], folder.id).length;
    if (!confirm(t.notes.folders.confirmDelete(folder.name, count))) return;
    try {
      await api.deleteFolder(folder.id);
      // The server keeps the documents and takes them out of the folder; this
      // does the same here rather than loading everything again.
      onChange((all) => all && all.map((m) => (m.folderId === folder.id ? withoutFolder(m) : m)));
      onFoldersChange((all) => all && all.filter((f) => f.id !== folder.id));
      show("all");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function move(material: Material, folderId: string | null) {
    try {
      const moved = await api.moveToFolder(material.id, folderId);
      onChange((all) => all && all.map((m) => (m.id === moved.id ? moved : m)));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function startNaming(mode: "new" | "rename") {
    setNaming(mode);
    setFolderName(mode === "rename" && openFolder ? openFolder.name : "");
  }

  const sortedFolders = folderOrder(folders, t.locale);

  return (
    <section className="card notes-box" id="notes" aria-labelledby="notes-title" ref={boxRef}>
      <div className="notes-head">
        <span className="title-icon" aria-hidden>
          <HeadIcon className="icon" size={24} strokeWidth={ICON_STROKE} />
        </span>
        <div>
          <h2 id="notes-title">{t.notes.title}</h2>
          <p className="muted">{t.notes.lede}</p>
        </div>
      </div>

      <div className="notes-folders">
        <div className="segmented notes-folder-tabs" role="group" aria-label={t.notes.folders.label}>
          <button type="button" className={view === "all" ? "active" : ""} aria-pressed={view === "all"} onClick={() => show("all")}>
            {t.notes.folders.all}
            <span className="folder-count">{documents.length}</span>
          </button>
          {sortedFolders.map((f) => {
            const count = inView(documents, f.id).length;
            return (
              <button
                key={f.id}
                type="button"
                className={view === f.id ? "active" : ""}
                aria-pressed={view === f.id}
                aria-label={t.notes.folders.count(f.name, count)}
                onClick={() => show(f.id)}
              >
                <Folder size={15} strokeWidth={ICON_STROKE} aria-hidden />
                {f.name}
                <span className="folder-count">{count}</span>
              </button>
            );
          })}
        </div>
        {naming !== "new" && (
          <button type="button" className="chip notes-folder-new" onClick={() => startNaming("new")}>
            <FolderPlus size={15} strokeWidth={ICON_STROKE} aria-hidden />
            {t.notes.folders.new}
          </button>
        )}
      </div>

      {naming && (
        <form className="notes-folder-form" onSubmit={saveFolder}>
          <input
            type="text"
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder={t.notes.folders.namePlaceholder}
            aria-label={t.notes.folders.name}
            maxLength={MAX_FOLDER_NAME}
            autoFocus
            onKeyDown={(e) => e.key === "Escape" && setNaming(null)}
          />
          <button type="submit" className="button" disabled={!folderName.trim()}>
            {naming === "rename" ? t.notes.folders.save : t.notes.folders.create}
          </button>
          <button type="button" className="button-quiet" onClick={() => setNaming(null)}>
            {t.notes.folders.cancel}
          </button>
        </form>
      )}

      {openFolder && naming !== "rename" && (
        <div className="notes-folder-bar">
          <span className="small muted">{t.notes.folders.addingTo(openFolder.name)}</span>
          <button type="button" className="link-button small" onClick={() => startNaming("rename")}>
            <Pencil size={14} strokeWidth={ICON_STROKE} aria-hidden /> {t.notes.folders.rename}
          </button>
          <button type="button" className="link-button small notes-folder-delete" onClick={() => void removeFolder(openFolder)}>
            <Trash2 size={14} strokeWidth={ICON_STROKE} aria-hidden /> {t.notes.folders.delete}
          </button>
        </div>
      )}

      <div className="notes-add">
        <label className={`dropzone notes-drop${busy ? " busy" : ""}`}>
          <input
            type="file"
            accept={ACCEPTED_EXTENSIONS.join(",")}
            disabled={busy}
            onChange={(e) => {
              pickFile(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
          <Upload className="icon" size={22} strokeWidth={ICON_STROKE} aria-hidden />
          <span className="dropzone-text">
            <strong>{busy ? t.notes.uploading : t.notes.upload}</strong> · {t.add.fileKinds(size(MAX_UPLOAD_BYTES))}
          </span>
        </label>
        {pasting ? (
          <form className="notes-paste" onSubmit={paste}>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} placeholder={t.add.pastePlaceholder} aria-label={t.add.text} />
            {text.length > MAX_PASTED_CHARACTERS && <p className="notice notice-error">{t.add.tooMuchText}</p>}
            <div className="notes-paste-row">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.add.textTitlePlaceholder}
                aria-label={t.add.titleOptional}
                maxLength={200}
              />
              <button type="submit" className="button" disabled={busy || !text.trim() || text.length > MAX_PASTED_CHARACTERS}>
                {busy ? t.notes.uploading : t.notes.openIt}
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="link-button notes-paste-open" onClick={() => setPasting(true)}>
            {t.notes.pasteInstead}
          </button>
        )}
        {error && <p className="notice notice-error">{error}</p>}
      </div>

      {openFolder && !chosen && <p className="muted notes-folder-empty">{t.notes.folders.empty}</p>}

      {chosen && (
        <>
          <label className="notes-which">
            <span className="small muted">{t.notes.which}</span>
            <select value={chosen.id} onChange={(e) => setChosenId(e.target.value)}>
              {ordered.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>

          <ul className="notes-tiles">
            {tiles.map(({ action, Icon, title, text }) => (
              <li key={action}>
                <Link className="notes-tile" to={workspaceLink(chosen, action)}>
                  <Icon className="icon" size={22} strokeWidth={ICON_STROKE} aria-hidden />
                  <strong>{title}</strong>
                  <span className="muted small">{text}</span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="notes-latest">
            <h3>{openFolder ? openFolder.name : t.notes.latest}</h3>
            <ul className="recent notes-list">
              {ordered.map((m) => {
                const done = m.workspace && describeNotes(m.workspace, t.notes);
                return (
                  <li key={m.id}>
                    <Link to={workspaceLink(m)}>
                      <span className="material-title">{m.title}</span>
                      <span className="notes-open">{t.notes.open} →</span>
                      <span className="muted small">
                        {done || t.notes.nothingYet} ·{" "}
                        {m.workspace ? t.notes.updated(date(m.workspace.updatedAt)) : t.subject.added(date(m.createdAt))}
                      </span>
                    </Link>
                    {folders.length > 0 && (
                      <select
                        className="notes-move"
                        value={m.folderId && folders.some((f) => f.id === m.folderId) ? m.folderId : ""}
                        onChange={(e) => void move(m, e.target.value || null)}
                        aria-label={t.notes.folders.moveNamed(m.title)}
                        title={t.notes.folders.moveNamed(m.title)}
                      >
                        <option value="">{t.notes.folders.none}</option>
                        {sortedFolders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => void remove(m)}
                      aria-label={t.notes.deleteNamed(m.title)}
                      title={t.notes.deleteNamed(m.title)}
                    >
                      <Trash2 size={16} strokeWidth={ICON_STROKE} aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}

function withoutFolder(material: Material): Material {
  const { folderId: _gone, ...rest } = material;
  return rest;
}
