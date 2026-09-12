import {
  SUBJECTS,
  STUDY_KINDS,
  isStudyKind,
  isSubjectId,
  type Material,
  type StudyItem,
  type StudyKind,
  type StudyOptions,
} from "@tilearn/shared";
import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, useParams } from "react-router-dom";
import { api } from "../api";
import { StudyOptionsForm } from "../components/StudyOptionsForm";
import { KIND_BLURBS, KIND_LABELS, describeSource } from "../labels";
import { ExamView } from "../study/ExamView";
import { OverviewView } from "../study/OverviewView";
import { QuizView } from "../study/QuizView";
import { SummaryView } from "../study/SummaryView";

type Loaded = StudyItem | null | undefined; // undefined: still loading, null: not made yet

export function MaterialPage() {
  const { subject, id, kind = "summary" } = useParams();
  if (!isSubjectId(subject) || !id) return <Navigate to="/" replace />;
  if (!isStudyKind(kind)) return <Navigate to={`/${subject}/${id}`} replace />;
  return <MaterialStudy key={id} id={id} kind={kind} />;
}

function MaterialStudy({ id, kind }: { id: string; kind: StudyKind }) {
  const [material, setMaterial] = useState<Material | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [items, setItems] = useState<Partial<Record<StudyKind, Loaded>>>({});
  // Kept per kind, so a student can start a mock exam, switch to the summary
  // while it is written, and come back to find it ready.
  const [making, setMaking] = useState<Partial<Record<StudyKind, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<StudyKind, string>>>({});
  const [remaking, setRemaking] = useState(false);

  useEffect(() => {
    api.material(id).then(setMaterial, (e: Error) => setMissing(e.message));
  }, [id]);

  useEffect(() => {
    if (items[kind] !== undefined) return;
    api.study(id, kind).then(
      (item) => setItems((current) => ({ ...current, [kind]: item })),
      (e: Error) => setErrors((current) => ({ ...current, [kind]: e.message })),
    );
  }, [id, kind, items]);

  useEffect(() => setRemaking(false), [kind]);

  async function make(target: StudyKind, options: StudyOptions) {
    setMaking((current) => ({ ...current, [target]: true }));
    setErrors((current) => ({ ...current, [target]: undefined }));
    try {
      const { item, material: updated } = await api.generate(id, target, options);
      setItems((current) => ({ ...current, [target]: item }));
      setMaterial(updated);
      setRemaking(false);
    } catch (e) {
      setErrors((current) => ({ ...current, [target]: (e as Error).message }));
    } finally {
      setMaking((current) => ({ ...current, [target]: false }));
    }
  }

  if (missing) {
    return (
      <div className="card">
        <p>{missing}</p>
        <Link to="/">Back to subjects</Link>
      </div>
    );
  }
  if (!material) return <p className="muted">Loading…</p>;

  const subject = SUBJECTS[material.subject];
  const item = items[kind];
  const error = errors[kind];

  return (
    <div className={`subject-${material.subject}`}>
      <nav className="crumbs">
        <Link to="/">Subjects</Link> / <Link to={`/${subject.id}`}>{subject.name}</Link>
      </nav>
      <header className="material-header">
        <h1>{material.title}</h1>
        <p className="muted small">
          {describeSource(material.source)}
          {material.source.kind === "file" && (
            <>
              {" · "}
              <a href={api.fileUrl(material.id)}>Download original</a>
            </>
          )}
        </p>
      </header>

      <nav className="tabs" aria-label="Study material">
        {STUDY_KINDS.map((k) => (
          <NavLink key={k} to={`/${subject.id}/${material.id}/${k}`} className={() => (k === kind ? "tab active" : "tab")}>
            {KIND_LABELS[k]}
            {making[k] && <span className="dot" aria-label="being made" />}
          </NavLink>
        ))}
      </nav>

      {error && <p className="notice notice-error">{error}</p>}

      {making[kind] ? (
        <div className="card making">
          <div className="spinner" aria-hidden />
          <div>
            <p>
              <strong>Writing your {KIND_LABELS[kind].toLowerCase()}…</strong>
            </p>
            <p className="muted">
              This usually takes one to three minutes. You can read another tab meanwhile; it will be here when you come back.
            </p>
          </div>
        </div>
      ) : item === undefined && !error ? (
        <p className="muted">Loading…</p>
      ) : item === null || item === undefined || remaking ? (
        <div className="card">
          <h2>{remaking ? `Make a new ${KIND_LABELS[kind].toLowerCase()}` : KIND_LABELS[kind]}</h2>
          <p>{KIND_BLURBS[kind]}</p>
          <StudyOptionsForm
            kind={kind}
            initial={item?.options}
            onSubmit={(options) => make(kind, options)}
            onCancel={remaking ? () => setRemaking(false) : undefined}
            submitLabel={remaking ? "Replace it" : `Make my ${KIND_LABELS[kind].toLowerCase()}`}
          />
        </div>
      ) : (
        <>
          <StudyView item={item} />
          <footer className="study-footer muted small">
            Made {new Date(item.generatedAt).toLocaleString()} ·{" "}
            <button className="link-button" onClick={() => setRemaking(true)}>
              Make a new one
            </button>
            <span className="disclaimer">Written by AI from your material. Check anything that looks wrong against your notes.</span>
          </footer>
        </>
      )}
    </div>
  );
}

function StudyView({ item }: { item: StudyItem }) {
  // Keyed by generatedAt so answers and marks from an old quiz do not carry
  // over onto the questions of a new one.
  switch (item.kind) {
    case "summary":
      return <SummaryView content={(item as StudyItem<"summary">).content} />;
    case "overview":
      return <OverviewView content={(item as StudyItem<"overview">).content} />;
    case "quiz":
      return <QuizView key={item.generatedAt} quiz={(item as StudyItem<"quiz">).content} />;
    case "exam":
      return <ExamView key={item.generatedAt} exam={(item as StudyItem<"exam">).content} />;
  }
}
