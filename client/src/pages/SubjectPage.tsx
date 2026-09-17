import { STUDY_KINDS, isSubjectId, subjectText, type Material, type SubjectId } from "@tilearn/shared";
import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { api } from "../api";
import { AddMaterial } from "../components/AddMaterial";
import { FormulaTopicsCard, PracticeCard, Rail } from "../components/Rail";
import { useLanguage } from "../i18n";
import { SubjectIcon } from "../icons";
import { FORMULA_TOPIC_COUNTS, PRACTICE_PROBLEM_COUNTS, describeSource } from "../labels";

export function SubjectPage() {
  const { subject } = useParams();
  if (!isSubjectId(subject)) return <Navigate to="/" replace />;
  return <SubjectMaterials key={subject} subject={subject} />;
}

function SubjectMaterials({ subject }: { subject: SubjectId }) {
  const { language, t, date } = useLanguage();
  const info = subjectText(subject, language);
  const [materials, setMaterials] = useState<Material[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The upload form sits behind a button, so a student's materials come first.
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    api.materials(subject).then(setMaterials, (e: Error) => setError(e.message));
  }, [subject]);

  // With nothing added yet there is nothing to show but the form, so it opens
  // by itself rather than making the student find the button first.
  useEffect(() => {
    if (materials?.length === 0) setAdding(true);
  }, [materials]);

  async function remove(material: Material) {
    if (!confirm(t.subject.confirmDelete(material.title))) return;
    try {
      await api.deleteMaterial(material.id);
      setMaterials((current) => current?.filter((m) => m.id !== material.id) ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className={`subject-${subject}`}>
      <nav className="crumbs">
        <Link to="/">{t.subjects}</Link> / {info.name}
      </nav>
      <div className="title-row">
        <SubjectIcon subject={subject} />
        <h1 className="subject-heading">{info.name}</h1>
      </div>
      <p className="lede">{info.tagline}</p>

      <div className="with-rail">
        <section>
          <div className="section-head">
            <h2>{t.subject.yourMaterials}</h2>
            <button type="button" className="button-quiet" aria-expanded={adding} onClick={() => setAdding((a) => !a)}>
              {adding ? (
                t.subject.closeAdd
              ) : (
                <>
                  <span aria-hidden>+ </span>
                  {t.subject.addMaterial}
                </>
              )}
            </button>
          </div>

          {adding && <AddMaterial subject={subject} />}

          {error && <p className="notice notice-error">{error}</p>}
          {materials === null && !error && <p className="muted">{t.loading}</p>}
          {materials?.length === 0 && <p className="muted">{t.subject.noMaterials}</p>}
          <ul className="material-list">
            {materials?.map((m) => (
              <li key={m.id} className="material-row">
                <Link to={`/${subject}/${m.id}`} className="material-link">
                  <span className="material-title">{m.title}</span>
                  <span className="muted small">
                    {describeSource(m.source, t)} · {t.subject.added(date(m.createdAt))}
                  </span>
                  <span className="made">
                    {STUDY_KINDS.filter((k) => m.study[k]).map((k) => (
                      <span key={k} className="pill">
                        {t.kinds[k]}
                      </span>
                    ))}
                  </span>
                </Link>
                <button className="button-quiet" onClick={() => remove(m)} aria-label={t.subject.deleteNamed(m.title)}>
                  {t.subject.delete}
                </button>
              </li>
            ))}
          </ul>
        </section>

        <Rail
          summary={
            <>
              <strong>{t.sheet.title(info.name)}</strong>{" "}
              <span className="muted">
                · {t.sheet.topicCount(FORMULA_TOPIC_COUNTS[subject])}
                {/* Only mentioned once there is something to practise, so the
                    folded bar on a phone does not promise an empty page. */}
                {PRACTICE_PROBLEM_COUNTS[subject] > 0 && ` · ${t.practice.problemCount(PRACTICE_PROBLEM_COUNTS[subject])}`}
              </span>
            </>
          }
        >
          <FormulaTopicsCard subject={subject} />
          {PRACTICE_PROBLEM_COUNTS[subject] > 0 && <PracticeCard subject={subject} />}
        </Rail>
      </div>
    </div>
  );
}
