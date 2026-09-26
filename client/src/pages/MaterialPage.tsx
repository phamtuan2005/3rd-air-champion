import {
  STUDY_KINDS,
  isStudyKind,
  isSubjectId,
  subjectText,
  type Material,
  type StudyItem,
  type StudyKind,
  type StudyOptions,
} from "@tilearn/shared";
import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, useParams } from "react-router-dom";
import { api } from "../api";
import { attemptKey } from "../attempts";
import { FormulaTopicsCard, ProgressCard, Rail } from "../components/Rail";
import { StudyOptionsForm } from "../components/StudyOptionsForm";
import { StudySkeleton } from "../components/StudySkeleton";
import { useLanguage } from "../i18n";
import { ICON_STROKE, KIND_ICONS, WORKSPACE_ICON } from "../icons";
import { describeSource } from "../labels";
import { rememberOpened } from "../lastOpened";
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
  const { language, t, dateTime } = useLanguage();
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

  // For the home page's Continue card. Only once the material has loaded, so a
  // broken or deleted link never becomes the place the student is sent back to.
  const materialId = material?.id;
  useEffect(() => {
    if (materialId) rememberOpened({ id: materialId, kind });
  }, [materialId, kind]);

  async function make(target: StudyKind, options: StudyOptions) {
    setMaking((current) => ({ ...current, [target]: true }));
    setErrors((current) => ({ ...current, [target]: undefined }));
    try {
      // Always in the language the student has TiLearn in right now, even when
      // the form was filled in from an item made in the other language.
      const { item, material: updated } = await api.generate(id, target, { ...options, language });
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
        <Link to="/">{t.material.backToSubjects}</Link>
      </div>
    );
  }
  if (!material) return <p className="muted">{t.loading}</p>;
  // One of the student's own documents, reached through an address with a
  // subject in it: it has no study tabs, only its workspace.
  if (material.subject === null) return <Navigate to={`/notes/${material.id}`} replace />;

  const subject = { id: material.subject, ...subjectText(material.subject, language) };
  const item = items[kind];
  const error = errors[kind];
  const madeCount = STUDY_KINDS.filter((k) => material.study[k]).length;
  const KindIcon = KIND_ICONS[kind];
  const WorkspaceIcon = WORKSPACE_ICON;

  return (
    <div className={`subject-${material.subject}`}>
      <nav className="crumbs">
        <Link to="/">{t.subjects}</Link> / <Link to={`/${subject.id}`}>{subject.name}</Link>
      </nav>
      <header className="material-header">
        <h1>{material.title}</h1>
        <p className="muted small">
          {describeSource(material.source, t)}
          {material.source.kind === "file" && (
            <>
              {" · "}
              <a href={api.fileUrl(material.id)}>{t.material.downloadOriginal}</a>
            </>
          )}
        </p>
      </header>

      <div className="with-rail">
        <div>
          <nav className="tabs" aria-label={t.material.tabs}>
            {STUDY_KINDS.map((k) => {
              const Icon = KIND_ICONS[k];
              return (
                <NavLink key={k} to={`/${subject.id}/${material.id}/${k}`} className={() => (k === kind ? "tab active" : "tab")}>
                  <Icon className="icon" size={17} strokeWidth={ICON_STROKE} aria-hidden />
                  {t.kinds[k]}
                  {making[k] && <span className="dot" aria-label={t.material.beingMade} />}
                </NavLink>
              );
            })}
            {/* Not one of the four generated kinds: the student's own marks and
                boards, on a page of its own because it needs the whole screen. */}
            <Link to={`/${subject.id}/${material.id}/workspace`} className="tab tab-workspace">
              <WorkspaceIcon className="icon" size={17} strokeWidth={ICON_STROKE} aria-hidden />
              {t.workspace.tab}
            </Link>
          </nav>

          {error && <p className="notice notice-error">{error}</p>}

          {making[kind] ? (
            <div className="card making">
              <div className="spinner" aria-hidden />
              <div>
                <p>
                  <strong>{t.writing[kind]}</strong>
                </p>
                <p className="muted">{t.material.writingTakes}</p>
              </div>
            </div>
          ) : item === undefined && !error ? (
            <p className="muted">{t.loading}</p>
          ) : item === null && !remaking ? (
            // Not made yet: the shape of what it will be, with the button on top,
            // so the student sees what a generation gets them before paying for one.
            <div className="preview">
              <StudySkeleton kind={kind} />
              <div className="card preview-card">
                <span className="title-icon" aria-hidden>
                  <KindIcon className="icon" size={22} strokeWidth={ICON_STROKE} />
                </span>
                <h2>{t.kinds[kind]}</h2>
                <p>{t.blurbs[kind]}</p>
                <StudyOptionsForm
                  kind={kind}
                  onSubmit={(options) => make(kind, options)}
                  submitLabel={t.make[kind]}
                  cancelLabel={t.material.keepCurrent}
                />
              </div>
            </div>
          ) : item === null || item === undefined || remaking ? (
            <div className="card">
              <h2>{remaking ? t.makeNewTitle[kind] : t.kinds[kind]}</h2>
              <p>{t.blurbs[kind]}</p>
              <StudyOptionsForm
                kind={kind}
                initial={item?.options}
                onSubmit={(options) => make(kind, options)}
                onCancel={remaking ? () => setRemaking(false) : undefined}
                submitLabel={remaking ? t.material.replace : t.make[kind]}
                cancelLabel={t.material.keepCurrent}
              />
            </div>
          ) : (
            <>
              {/* Items made before languages existed carry no language; only a known
                  mismatch gets the note. */}
              {item.options.language && item.options.language !== language && (
                <p className="notice">
                  {t.material.otherLanguage(t.languageName[item.options.language])}{" "}
                  <button className="link-button" onClick={() => setRemaking(true)}>
                    {t.material.makeNew}
                  </button>
                </p>
              )}
              <StudyView item={item} materialId={material.id} />
              <footer className="study-footer muted small">
                {t.material.made(dateTime(item.generatedAt))} ·{" "}
                <button className="link-button" onClick={() => setRemaking(true)}>
                  {t.material.makeNew}
                </button>
                <span className="disclaimer">{t.material.disclaimer}</span>
              </footer>
            </>
          )}
        </div>

        <Rail
          summary={
            <>
              <strong>{t.rail.madeOf(madeCount, STUDY_KINDS.length)}</strong> <span className="muted">· {t.sheet.title(subject.name)}</span>
            </>
          }
        >
          <ProgressCard material={material} active={kind} making={making} />
          <FormulaTopicsCard subject={material.subject} />
        </Rail>
      </div>
    </div>
  );
}

function StudyView({ item, materialId }: { item: StudyItem; materialId: string }) {
  // Keyed by generatedAt so answers and marks from an old quiz do not carry
  // over onto the questions of a new one. The saved attempt is keyed on it too,
  // for the same reason.
  const attemptId = attemptKey(materialId, item.kind, item.generatedAt);
  switch (item.kind) {
    case "summary":
      return <SummaryView content={(item as StudyItem<"summary">).content} />;
    case "overview":
      return <OverviewView content={(item as StudyItem<"overview">).content} />;
    case "quiz":
      return <QuizView key={item.generatedAt} attemptId={attemptId} quiz={(item as StudyItem<"quiz">).content} />;
    case "exam":
      return <ExamView key={item.generatedAt} attemptId={attemptId} exam={(item as StudyItem<"exam">).content} />;
  }
}
