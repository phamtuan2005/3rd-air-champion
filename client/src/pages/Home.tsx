import { SUBJECT_IDS, hasSubject, subjectText, type Material, type NoteFolder, type SubjectId } from "@tilearn/shared";
import { FilePlus, Highlighter, Sigma, StickyNote } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { KindDots } from "../components/KindDots";
import { NotesBox } from "../components/NotesBox";
import { useLanguage } from "../i18n";
import { ICON_STROKE, KIND_ICONS, SubjectIcon } from "../icons";
import { FORMULA_TOPIC_COUNTS, describeSource } from "../labels";
import { continueWith, newestFirst, readOpened, type ContinueWith } from "../lastOpened";

const RECENT_COUNT = 5;

export function Home() {
  const { language, t, date } = useLanguage();
  const [everything, setEverything] = useState<Material[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [folders, setFolders] = useState<NoteFolder[] | null>(null);

  useEffect(() => {
    api.allMaterials().then(setEverything, (e: Error) => setError(e.message));
    api.folders().then(setFolders, (e: Error) => setError(e.message));
  }, []);

  // The student's own subject-less documents belong to the notes box alone;
  // the rest of the page is about the subjects.
  const materials = everything?.filter(hasSubject) ?? null;
  const documents = everything?.filter((m) => !hasSubject(m)) ?? null;

  // Only once the list has loaded: a student with materials should not see
  // the first-visit steps flash up while it is on its way.
  const firstVisit = materials?.length === 0;
  const next = materials ? continueWith(materials, readOpened()) : null;

  return (
    <div className="home">
      <Hero />

      {error && <p className="notice notice-error">{error}</p>}
      {next && <ContinueCard next={next} />}
      {firstVisit && <HowItWorks />}
      <NotesBox documents={documents} folders={folders} onChange={setEverything} onFoldersChange={setFolders} />

      <section>
        <div className="section-head">
          <h2>{firstVisit ? t.home.pickSubject : t.subjects}</h2>
        </div>
        <div className="subject-grid">
          {SUBJECT_IDS.map((id) => (
            <SubjectCard
              key={id}
              id={id}
              materialCount={materials && !firstVisit ? materials.filter((m) => m.subject === id).length : null}
              firstVisit={firstVisit}
            />
          ))}
        </div>
      </section>

      {materials && materials.length > 0 && (
        <section>
          <div className="section-head">
            <h2>{t.home.recentlyAdded}</h2>
          </div>
          <ul className="card recent">
            {newestFirst(materials)
              .slice(0, RECENT_COUNT)
              .map((m) => (
                <li key={m.id} className={`subject-${m.subject}`}>
                  <Link to={`/${m.subject}/${m.id}`}>
                    <span className="material-title">{m.title}</span>
                    <KindDots material={m} />
                    <span className="muted small">
                      <span className="recent-subject">{subjectText(m.subject, language).name}</span> · {describeSource(m.source, t)} ·{" "}
                      {t.subject.added(date(m.createdAt))}
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ContinueCard({ next }: { next: ContinueWith }) {
  const { t } = useLanguage();
  const { material, kind, resumed } = next;
  return (
    <section className={`card continue subject-${material.subject}`}>
      <SubjectIcon subject={material.subject} />
      <div>
        <div className="continue-label">{resumed ? t.home.continueLabel : t.home.newestLabel}</div>
        <div className="continue-title">{material.title}</div>
      </div>
      <KindDots material={material} here={resumed ? kind : undefined} />
      <Link className="button" to={`/${material.subject}/${material.id}/${kind}`}>
        {resumed ? t.home.backTo[kind] : t.home.open} →
      </Link>
    </section>
  );
}

function HowItWorks() {
  const { t } = useLanguage();
  // The steps reuse the study tabs' icons, so a student recognises them later.
  const steps = [
    { key: "add", Icon: FilePlus, title: t.home.stepAdd, text: t.home.steps.add },
    ...(["summary", "quiz", "exam"] as const).map((k) => ({ key: k, Icon: KIND_ICONS[k], title: t.kinds[k], text: t.home.steps[k] })),
  ];
  return (
    <section>
      <div className="section-head">
        <h2>{t.home.howItWorks}</h2>
        <span className="muted small">{t.home.howItWorksNote}</span>
      </div>
      <ol className="card steps">
        {steps.map(({ key, Icon, title, text }) => (
          <li key={key}>
            <Icon className="icon step-icon" size={26} strokeWidth={ICON_STROKE} aria-hidden />
            <strong>{title}</strong>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * What TiLearn is, then what it does. Set apart on a panel of its own, with
 * the subjects and writing tools as chips, because as two lines of plain text
 * over the cards the claim read like something pasted on top of the page.
 */
function Hero() {
  const { language, t } = useLanguage();
  const h = t.home;
  return (
    <section className="hero">
      <h1>{h.title}</h1>
      <p className="hero-intro">
        {h.intro.before}
        <mark className="hero-mark">{h.intro.marked}</mark>
        {h.intro.after}
      </p>
      <div className="hero-chips">
        <span className="hero-chip-label">{h.learnLabel}</span>
        <ul>
          {SUBJECT_IDS.map((id) => (
            <li key={id}>
              <Link to={`/${id}`} className={`hero-chip subject-${id}`}>
                <SubjectIcon subject={id} size={14} />
                {subjectText(id, language).name}
              </Link>
            </li>
          ))}
        </ul>
        <span className="hero-chip-label">{h.writeLabel}</span>
        <ul>
          {(
            [
              ["pen", Highlighter],
              ["notes", StickyNote],
              ["formulas", Sigma],
            ] as const
          ).map(([key, Icon]) => (
            <li key={key}>
              <span className="hero-chip tool">
                <Icon size={14} strokeWidth={ICON_STROKE} aria-hidden />
                {h.writeTools[key]}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p className="lede">{h.lede}</p>
    </section>
  );
}

function SubjectCard({ id, materialCount, firstVisit }: { id: SubjectId; materialCount: number | null; firstVisit: boolean }) {
  const { language, t } = useLanguage();
  const subject = subjectText(id, language);
  return (
    <Link to={`/${id}`} className={`subject-card subject-${id}`}>
      <SubjectIcon subject={id} size={24} />
      <span className="subject-text">
        <span className="subject-name">{subject.name}</span>
        <span className="subject-tagline">{subject.tagline}</span>
      </span>
      <span className="subject-description">{subject.description}</span>
      <span className="subject-facts">
        <span>
          {materialCount !== null && `${t.home.materialCount(materialCount)} · `}
          {t.home.formulaTopics(FORMULA_TOPIC_COUNTS[id])}
        </span>
        <span className="subject-go">{firstVisit ? t.home.start : t.home.open} →</span>
      </span>
    </Link>
  );
}
