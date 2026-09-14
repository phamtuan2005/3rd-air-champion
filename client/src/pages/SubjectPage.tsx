import { STUDY_KINDS, isSubjectId, subjectText, type Material, type SubjectId } from "@tilearn/shared";
import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { api } from "../api";
import { AddMaterial } from "../components/AddMaterial";
import { useLanguage } from "../i18n";
import { FORMULA_TOPIC_COUNTS, describeSource } from "../labels";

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

  useEffect(() => {
    api.materials(subject).then(setMaterials, (e: Error) => setError(e.message));
  }, [subject]);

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
      <h1 className="subject-heading">{info.name}</h1>
      <p className="lede">{info.tagline}</p>

      <Link to={`/${subject}/formulas`} className="card sheet-link">
        <span className="sheet-link-title">{t.subject.sheetLinkTitle(info.name)}</span>
        <span className="muted small">{t.subject.sheetLinkText(FORMULA_TOPIC_COUNTS[subject])}</span>
      </Link>

      <AddMaterial subject={subject} />

      <section>
        <h2>{t.subject.yourMaterials}</h2>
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
    </div>
  );
}
