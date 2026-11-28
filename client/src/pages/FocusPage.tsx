import { ACCEPTED_EXTENSIONS, MAX_UPLOAD_BYTES, WORKSPACE_VERSION, subjectText, type Annotation, type Material, type Workspace } from "@tilearn/shared";
import { Crosshair, Upload } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useFocus } from "../focus";
import { ATTEMPT_STORAGE_KEY, hasWork, readDraft, type AttemptDraft } from "../focusSession";
import { useLanguage } from "../i18n";
import { ICON_STROKE } from "../icons";
import { describeSource, formatBytes } from "../labels";
import { workspaceLink } from "../notes";
import { DocumentPane } from "../workspace/DocumentPane";
import { change, redo, startHistory, undo, type History } from "../workspace/history";
import type { DocumentState, Undoable } from "../workspace/useWorkspace";

// Focus mode as an option of its own: the student brings one document, either
// uploaded here or one they uploaded before, and works on a clean copy of it
// with the rest of TiLearn out of reach. It used to be a button on the notes
// and workspace pages, which meant sitting down to focus with your own marks
// and summaries one glance away.

const CLOCK_MINUTES = [30, 45, 60, 90, 120] as const;

/** What the start page hands the session page: the clock, or null for none. */
interface BeginState {
  begin: number | null;
}

function writeDraft(draft: AttemptDraft) {
  try {
    sessionStorage.setItem(ATTEMPT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Storage full or refused (a very heavily inked PDF, a private window).
    // The session carries on; only surviving a reload is lost.
  }
}

function forgetDraft() {
  try {
    sessionStorage.removeItem(ATTEMPT_STORAGE_KEY);
  } catch {
    // Nothing to do: a draft that can't be removed was never stored either.
  }
}

/** /focus: pick a document and a clock. */
export function FocusStart() {
  const { language, t } = useLanguage();
  const f = t.focusPage;
  const navigate = useNavigate();
  const [materials, setMaterials] = useState<Material[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<Material | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.allMaterials().then(
      // A topic has no document to work on, so it isn't offered.
      (all) => setMaterials(all.filter((m) => m.source.kind !== "topic").sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
      (e: Error) => setError(e.message),
    );
  }, []);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setError(t.add.fileTooBig(formatBytes(file.size, t.locale), formatBytes(MAX_UPLOAD_BYTES, t.locale)));
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const material = await api.addDocument(file);
      setUploaded(material);
      setPicked(material.id);
      setMaterials((all) => (all ? [material, ...all] : [material]));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  function begin() {
    if (!picked) {
      setError(f.pickFirst);
      return;
    }
    writeDraft({ materialId: picked, fresh: uploaded?.id === picked, annotations: [], editedText: null });
    // Asked for here, inside the click, because browsers only allow full
    // screen in answer to one; the session page starting it later would be refused.
    document.documentElement.requestFullscreen?.().catch(() => undefined);
    navigate(`/focus/${picked}`, { state: { begin: minutes } satisfies BeginState });
  }

  return (
    <div className="focus-start">
      <h1 className="subject-heading">
        <Crosshair size={28} strokeWidth={ICON_STROKE} aria-hidden /> {f.title}
      </h1>
      <p className="lede">{f.lede}</p>

      <section className="card focus-step">
        <h2>{f.pickHeading}</h2>
        <label className="button-quiet focus-upload">
          <Upload size={16} strokeWidth={ICON_STROKE} aria-hidden />
          {uploading ? f.uploading : f.upload}
          <input type="file" className="visually-hidden" accept={ACCEPTED_EXTENSIONS.join(",")} onChange={upload} disabled={uploading} />
        </label>
        <span className="muted small"> {f.uploadHint(formatBytes(MAX_UPLOAD_BYTES, t.locale))}</span>

        <h3 className="focus-or">{f.orPick}</h3>
        <p className="muted small">{f.cleanCopy}</p>
        {materials === null ? (
          <p className="muted">{t.loading}</p>
        ) : materials.length === 0 ? (
          <p className="muted">{f.noneYet}</p>
        ) : (
          <ul className="focus-pick" role="radiogroup" aria-label={f.orPick}>
            {materials.map((m) => (
              <li key={m.id}>
                <label className={picked === m.id ? "focus-option picked" : "focus-option"}>
                  <input type="radio" name="focus-material" checked={picked === m.id} onChange={() => setPicked(m.id)} />
                  <span className="focus-option-title">{m.title}</span>
                  <span className="muted small">
                    {m.subject ? subjectText(m.subject, language).name : f.yourNotes} · {describeSource(m.source, t)}
                    {uploaded?.id === m.id && <> · {f.justUploaded}</>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card focus-step">
        <h2>{f.clockHeading}</h2>
        <div className="segmented" role="group" aria-label={f.clockHeading}>
          <button type="button" className={minutes === null ? "active" : ""} aria-pressed={minutes === null} onClick={() => setMinutes(null)}>
            {f.noClock}
          </button>
          {CLOCK_MINUTES.map((n) => (
            <button key={n} type="button" className={minutes === n ? "active" : ""} aria-pressed={minutes === n} onClick={() => setMinutes(n)}>
              {f.minutes(n)}
            </button>
          ))}
        </div>
        <p className="muted small">{minutes === null ? f.noClockHint : f.clockHint}</p>
      </section>

      {error && <p className="notice notice-error">{error}</p>}
      <button type="button" className="button focus-go" onClick={begin} disabled={uploading}>
        {minutes === null ? f.startFocus : f.startExam(minutes)}
      </button>
    </div>
  );
}

type Phase = "working" | "saving" | "failed" | "nothing" | "unsaved" | "over";

/** /focus/:id — the clean copy, while the session runs and while its attempt is saved. */
export function FocusSession() {
  const { id = "" } = useParams();
  const { t } = useLanguage();
  const f = t.focusPage;
  const navigate = useNavigate();
  const location = useLocation();
  const { session, start } = useFocus();
  const [material, setMaterial] = useState<Material | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Read once: after a reload mid-session, what was written so far comes back.
  const draft = useMemo(() => {
    try {
      return readDraft(sessionStorage.getItem(ATTEMPT_STORAGE_KEY), id);
    } catch {
      return null;
    }
  }, [id]);
  const fresh = draft?.fresh ?? false;
  const [history, setHistory] = useState<History<DocumentState>>(() =>
    startHistory({ annotations: (draft?.annotations ?? []) as Annotation[], editedText: draft?.editedText ?? null }),
  );
  const begin = (location.state as BeginState | null)?.begin;
  const [phase, setPhase] = useState<Phase>(() =>
    session || begin !== undefined ? "working" : draft && hasWork(draft) ? "unsaved" : "over",
  );

  useEffect(() => {
    api.material(id).then(setMaterial, (e: Error) => setMissing(e.message));
  }, [id]);

  // Start the session the start page asked for, once. The request is then
  // cleared from the history entry, or reloading after the session ended
  // would quietly start a new one.
  const begun = useRef(false);
  useEffect(() => {
    if (begin === undefined || begun.current) return;
    begun.current = true;
    if (!session) start(begin === null ? "focus" : "exam", begin === null ? undefined : Date.now() + begin * 60_000);
    navigate(location.pathname, { replace: true, state: null });
  }, [begin, session, start, navigate, location.pathname]);

  // Keep the attempt in this tab as it grows, so a reload doesn't lose it.
  const firstWrite = useRef(true);
  useEffect(() => {
    if (firstWrite.current) {
      firstWrite.current = false;
      return;
    }
    writeDraft({ materialId: id, fresh, annotations: history.present.annotations, editedText: history.present.editedText });
  }, [id, fresh, history.present]);

  const latest = useRef(history.present);
  latest.current = history.present;

  const save = useCallback(async () => {
    if (!material) return;
    const work = latest.current;
    if (!hasWork(work)) {
      forgetDraft();
      setPhase("nothing");
      return;
    }
    setPhase("saving");
    setError(null);
    const workspace: Workspace = { version: WORKSPACE_VERSION, annotations: work.annotations, editedText: work.editedText, boards: [] };
    try {
      let saved = material;
      if (fresh) await api.saveWorkspace(material.id, workspace);
      else {
        const date = new Intl.DateTimeFormat(t.locale, { day: "numeric", month: "short" }).format(new Date());
        saved = await api.saveAttempt(material.id, f.attemptTitle(material.title, date), workspace);
      }
      forgetDraft();
      // Straight to the saved work, in the workspace where it can be carried on.
      navigate(workspaceLink(saved), { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setPhase("failed");
    }
  }, [material, fresh, navigate, t.locale, f]);

  // Hand-in, End, or the clock running out: the session ends in the bar, and
  // the attempt is saved here as soon as it does.
  const running = session !== null;
  const wasRunning = useRef(running);
  useEffect(() => {
    if (running) {
      wasRunning.current = true;
      setPhase("working");
      return;
    }
    if (wasRunning.current && material) {
      wasRunning.current = false;
      void save();
    }
  }, [running, material, save]);

  const doc: Undoable<DocumentState> = {
    value: history.present,
    set: (next, key = null) => setHistory((h) => change(h, typeof next === "function" ? next(h.present) : next, key)),
    undo: () => setHistory(undo),
    redo: () => setHistory(redo),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };

  if (missing) {
    return (
      <div className="card">
        <p>{missing}</p>
        <Link to="/focus">{f.startAnother}</Link>
      </div>
    );
  }
  // Also while the session the start page asked for is getting going, so the
  // "over" card doesn't flash up first.
  if (!material || (phase === "working" && !running)) return <p className="muted">{t.loading}</p>;

  if (phase !== "working") {
    return (
      <div className="card focus-after" role="status">
        <h1 className="workspace-title">{material.title}</h1>
        {phase === "saving" && <p>{f.saving}</p>}
        {phase === "failed" && (
          <>
            <p className="notice notice-error">{error}</p>
            <button type="button" className="button" onClick={() => void save()}>
              {f.tryAgain}
            </button>
          </>
        )}
        {phase === "unsaved" && (
          <>
            <p>{f.unsaved}</p>
            <button type="button" className="button" onClick={() => void save()}>
              {f.saveNow}
            </button>
          </>
        )}
        {phase === "nothing" && <p>{f.nothingWritten}</p>}
        {phase === "over" && <p>{f.over}</p>}
        {phase !== "saving" && (
          <p>
            <Link to="/focus">{f.startAnother}</Link>
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="workspace focus-session">
      <header className="workspace-head">
        <div>
          <h1 className="workspace-title">{material.title}</h1>
          <p className="muted small focus-clean">{fresh ? f.cleanNoteFresh : f.cleanNote}</p>
        </div>
      </header>
      <div className="workspace-panes">
        <div className="pane-slot">
          <DocumentPane material={material} doc={doc} />
        </div>
      </div>
    </div>
  );
}
