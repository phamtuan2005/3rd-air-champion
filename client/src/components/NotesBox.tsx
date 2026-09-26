import { ACCEPTED_EXTENSIONS, BOARD_KINDS, MAX_PASTED_CHARACTERS, MAX_UPLOAD_BYTES, type Material } from "@tilearn/shared";
import { Trash2, Upload } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useLanguage } from "../i18n";
import { BOARD_ICONS, ICON_STROKE, MARK_UP_ICON, WORKSPACE_ICON } from "../icons";
import { formatBytes } from "../labels";
import { defaultNotesMaterial, describeNotes, notesOrder, workspaceLink, type StartAction } from "../notes";

/**
 * The student's own documents, whatever class they are from or none: upload
 * or paste one, then mark it up or start a mind map, flow diagram or
 * flashcard deck for it. These have no subject, so they live here rather than
 * on a subject page, and get a workspace but no summary or quiz.
 */
export function NotesBox({ documents, onChange }: { documents: Material[] | null; onChange: (change: (all: Material[] | null) => Material[] | null) => void }) {
  const { t, date } = useLanguage();
  const navigate = useNavigate();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const size = (bytes: number) => formatBytes(bytes, t.locale);
  if (!documents) return null;

  const ordered = notesOrder(documents);
  const chosen = documents.find((m) => m.id === chosenId) ?? defaultNotesMaterial(documents);
  const HeadIcon = WORKSPACE_ICON;
  const tiles: { action: StartAction; Icon: typeof MARK_UP_ICON; title: string; text: string }[] = [
    { action: "markup", Icon: MARK_UP_ICON, title: t.notes.markUp, text: t.notes.markUpText },
    ...BOARD_KINDS.map((kind) => ({ action: kind, Icon: BOARD_ICONS[kind], title: t.workspace.kinds[kind], text: t.workspace.kindBlurbs[kind] })),
  ];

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
    void add(() => api.addDocument(file));
  }

  function paste(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || text.length > MAX_PASTED_CHARACTERS) return;
    void add(() => api.addNotes(text, title));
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

  return (
    <section className="card notes-box" aria-labelledby="notes-title">
      <div className="notes-head">
        <span className="title-icon" aria-hidden>
          <HeadIcon className="icon" size={24} strokeWidth={ICON_STROKE} />
        </span>
        <div>
          <h2 id="notes-title">{t.notes.title}</h2>
          <p className="muted">{t.notes.lede}</p>
        </div>
      </div>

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
            <h3>{t.notes.latest}</h3>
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
