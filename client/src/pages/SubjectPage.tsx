import { SUBJECTS, STUDY_KINDS, isSubjectId, type Material, type SubjectId } from "@tilearn/shared";
import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { api } from "../api";
import { AddMaterial } from "../components/AddMaterial";
import { KIND_LABELS, describeSource } from "../labels";

export function SubjectPage() {
  const { subject } = useParams();
  if (!isSubjectId(subject)) return <Navigate to="/" replace />;
  return <SubjectMaterials key={subject} subject={subject} />;
}

function SubjectMaterials({ subject }: { subject: SubjectId }) {
  const info = SUBJECTS[subject];
  const [materials, setMaterials] = useState<Material[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.materials(subject).then(setMaterials, (e: Error) => setError(e.message));
  }, [subject]);

  async function remove(material: Material) {
    if (!confirm(`Delete "${material.title}" and everything made from it?`)) return;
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
        <Link to="/">Subjects</Link> / {info.name}
      </nav>
      <h1 className="subject-heading">{info.name}</h1>
      <p className="lede">{info.tagline}</p>

      <AddMaterial subject={subject} />

      <section>
        <h2>Your materials</h2>
        {error && <p className="notice notice-error">{error}</p>}
        {materials === null && !error && <p className="muted">Loading…</p>}
        {materials?.length === 0 && <p className="muted">What you add above appears here, ready to revise from.</p>}
        <ul className="material-list">
          {materials?.map((m) => (
            <li key={m.id} className="material-row">
              <Link to={`/${subject}/${m.id}`} className="material-link">
                <span className="material-title">{m.title}</span>
                <span className="muted small">
                  {describeSource(m.source)} · added {new Date(m.createdAt).toLocaleDateString()}
                </span>
                <span className="made">
                  {STUDY_KINDS.filter((k) => m.study[k]).map((k) => (
                    <span key={k} className="pill">
                      {KIND_LABELS[k]}
                    </span>
                  ))}
                </span>
              </Link>
              <button className="button-quiet" onClick={() => remove(m)} aria-label={`Delete ${m.title}`}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
