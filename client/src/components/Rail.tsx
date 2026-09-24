import { STUDY_KINDS, subjectText, type Language, type Material, type StudyKind, type SubjectId } from "@tilearn/shared";
import { Check, ChevronDown, Circle } from "lucide-react";
import { useEffect, useId, useState, type MouseEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "../i18n";
import { ICON_STROKE, KIND_ICONS } from "../icons";
import { FORMULA_TOPIC_COUNTS, PRACTICE_PROBLEM_COUNTS, PRACTICE_TOPIC_COUNTS } from "../labels";

/**
 * The column beside a subject or material. On a phone it folds into one bar
 * under the title (`summary`), which opens with a tap.
 */
export function Rail({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const bodyId = useId();

  // Following a link inside keeps this component mounted (the material page
  // only changes tab), so the bar is folded again rather than left covering
  // the tab the student just chose.
  function closeOnLink(e: MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("a")) setOpen(false);
  }

  return (
    <aside className={open ? "rail open" : "rail"} aria-label={t.rail.label}>
      <button type="button" className="rail-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((o) => !o)}>
        <span className="rail-toggle-text">{summary}</span>
        <ChevronDown className="icon" size={18} strokeWidth={ICON_STROKE} aria-hidden />
      </button>
      <div className="rail-body" id={bodyId} onClick={closeOnLink}>
        {children}
      </div>
    </aside>
  );
}

export function ProgressCard({
  material,
  active,
  making,
}: {
  material: Material;
  active: StudyKind;
  making: Partial<Record<StudyKind, boolean>>;
}) {
  const { t } = useLanguage();
  const made = STUDY_KINDS.filter((k) => material.study[k]).length;
  return (
    <div className="card rail-card">
      <h2>{t.rail.thisMaterial}</h2>
      <p className="muted small">{t.rail.madeOf(made, STUDY_KINDS.length)}</p>
      <div className="progress-bar" aria-hidden>
        <span style={{ width: `${(made / STUDY_KINDS.length) * 100}%` }} />
      </div>
      <ul className="progress-list">
        {STUDY_KINDS.map((k) => {
          const Icon = KIND_ICONS[k];
          const isMade = Boolean(material.study[k]);
          return (
            <li key={k}>
              <Link
                to={`/${material.subject}/${material.id}/${k}`}
                className={isMade ? "made" : undefined}
                aria-current={k === active ? "page" : undefined}
              >
                <Icon className="icon" size={17} strokeWidth={ICON_STROKE} aria-hidden />
                <span>{t.kinds[k]}</span>
                {making[k] ? (
                  <span className="status">{t.rail.beingMade}</span>
                ) : isMade ? (
                  <span className="status status-made">
                    <Check className="icon" size={14} strokeWidth={2} aria-hidden />
                    {t.rail.made}
                  </span>
                ) : (
                  <span className="status">
                    <Circle className="icon" size={12} strokeWidth={2} aria-hidden />
                    {t.rail.notYet}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface TopicLink {
  id: string;
  name: string;
  count: number;
}

/**
 * The subject's formula topics in the student's language. Imported on demand
 * rather than at the top, because a static import would pull all three formula
 * sheets into the main bundle, which labels.ts exists to avoid.
 */
function useFormulaTopics(subject: SubjectId, language: Language): TopicLink[] | null {
  const [topics, setTopics] = useState<TopicLink[] | null>(null);
  useEffect(() => {
    let current = true;
    setTopics(null);
    import("@tilearn/shared/formulas")
      .then(({ formulaSheet }) => {
        if (current) setTopics(formulaSheet(subject, language).map((topic) => ({ id: topic.id, name: topic.name, count: topic.formulas.length })));
      })
      .catch(() => {
        // The chunk failed to load (offline, or a deploy replaced it). The card
        // keeps its topic count and its link to the sheet, which still work.
      });
    return () => {
      current = false;
    };
  }, [subject, language]);
  return topics;
}

export function FormulaTopicsCard({ subject }: { subject: SubjectId }) {
  const { language, t } = useLanguage();
  const info = subjectText(subject, language);
  const topics = useFormulaTopics(subject, language);
  const sheet = `/${subject}/formulas`;
  const formulas = topics?.reduce((sum, topic) => sum + topic.count, 0);

  return (
    <div className="card rail-card">
      <h2>
        <Link to={sheet}>{t.sheet.title(info.name)}</Link>
      </h2>
      <p className="muted small">
        {t.sheet.topicCount(FORMULA_TOPIC_COUNTS[subject])}
        {formulas !== undefined && ` · ${t.sheet.formulaCount(formulas)}`}
      </p>
      {topics && (
        <ul className="topic-list">
          {topics.map((topic) => (
            <li key={topic.id}>
              {/* Topic ids are the sheet's link anchors, which the sheet scrolls to on arrival. */}
              <Link to={`${sheet}#${topic.id}`}>{topic.name}</Link>
              <span>{topic.count}</span>
            </li>
          ))}
        </ul>
      )}
      <Link to={sheet} className="rail-link">
        {t.rail.openSheet} →
      </Link>
      <Link to={`/${subject}/flashcards`} className="rail-link">
        {t.flashcards.open} →
      </Link>
    </div>
  );
}

/**
 * The way in to the practice problems.
 *
 * Deliberately without a topic list: the formula card right above already
 * lists the same topics, and the counts come from labels.ts, so this card
 * costs the main bundle nothing and needs no dynamic import of its own.
 */
export function PracticeCard({ subject }: { subject: SubjectId }) {
  const { language, t } = useLanguage();
  const info = subjectText(subject, language);
  const page = `/${subject}/practice`;

  return (
    <div className="card rail-card">
      <h2>
        <Link to={page}>{t.practice.title(info.name)}</Link>
      </h2>
      <p className="muted small">
        {t.sheet.topicCount(PRACTICE_TOPIC_COUNTS[subject])} · {t.practice.problemCount(PRACTICE_PROBLEM_COUNTS[subject])}
      </p>
      <p className="muted small">{t.practice.checkedByHand}</p>
      <Link to={page} className="rail-link">
        {t.practice.openPractice} →
      </Link>
    </div>
  );
}
