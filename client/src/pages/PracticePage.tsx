import { DIFFICULTIES, isSubjectId, subjectText, type Difficulty, type SubjectId } from "@tilearn/shared";
import { practiceSet, type PracticeProblem, type PracticeTopicView } from "@tilearn/shared/practice";
import { Check, Lightbulb, ListOrdered } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Rich } from "../components/Rich";
import { TopicNavigation } from "../components/TopicNavigation";
import { useLanguage } from "../i18n";
import { ICON_STROKE } from "../icons";
import { PRACTICE_TOPIC_COUNTS } from "../labels";

type Level = Difficulty | "all";

export default function PracticePage() {
  const { subject } = useParams();
  if (!isSubjectId(subject)) return <Navigate to="/" replace />;
  // Nothing written for this subject yet, so there is no page to show.
  if (PRACTICE_TOPIC_COUNTS[subject] === 0) return <Navigate to={`/${subject}`} replace />;
  return <Practice key={subject} subject={subject} />;
}

function Practice({ subject }: { subject: SubjectId }) {
  const { language, t } = useLanguage();
  const info = subjectText(subject, language);
  const topics = useMemo(() => practiceSet(subject, language), [subject, language]);
  const [level, setLevel] = useState<Level>("all");

  const shown: PracticeTopicView[] = useMemo(() => {
    if (level === "all") return topics;
    return topics
      .map((topic) => ({ ...topic, problems: topic.problems.filter((p) => p.difficulty === level) }))
      .filter((topic) => topic.problems.length > 0);
  }, [topics, level]);

  const count = shown.reduce((sum, topic) => sum + topic.problems.length, 0);

  // Like the formula sheet: a link straight to a topic (…/practice#vectors)
  // arrives before the topic is on the page, so the browser gives up scrolling.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <div className={`subject-${subject} practice-page`}>
      <nav className="crumbs">
        <Link to="/">{t.subjects}</Link> / <Link to={`/${subject}`}>{info.name}</Link>
      </nav>
      <h1 className="subject-heading">{t.practice.title(info.name)}</h1>
      <p className="lede">{t.practice.lede}</p>
      <p className="muted small">{t.practice.checkedByHand}</p>

      <div className="practice-tools">
        <div className="segmented" role="group" aria-label={t.practice.level}>
          <button type="button" className={level === "all" ? "active" : ""} aria-pressed={level === "all"} onClick={() => setLevel("all")}>
            {t.practice.allLevels}
          </button>
          {DIFFICULTIES.map((d) => (
            <button key={d} type="button" className={level === d ? "active" : ""} aria-pressed={level === d} onClick={() => setLevel(d)}>
              {t.practice.levels[d]}
            </button>
          ))}
        </div>
        <button className="button-quiet" onClick={() => window.print()}>
          {t.practice.print}
        </button>
      </div>

      {/* Follows the level filter, so the counts and the topics listed are the
          ones actually on the page below. */}
      {shown.length > 0 && (
        <TopicNavigation
          topics={shown.map((topic) => ({ id: topic.id, name: topic.name, description: topic.description, count: topic.problems.length }))}
          title={t.sheet.topics}
          summary={`${t.sheet.topicCount(shown.length)} · ${t.practice.problemCount(count)}`}
          countHeading={t.practice.columnProblems}
        />
      )}

      <p className="muted small" aria-live="polite">
        {t.practice.problemCount(count)}
      </p>

      {count === 0 && level !== "all" && <p className="notice">{t.practice.noneAnywhere(t.practice.levels[level])}</p>}

      {shown.map((topic) => (
        <section key={topic.id} id={topic.id} className="practice-topic">
          <h2 tabIndex={-1}>{topic.name}</h2>
          <p className="muted">
            <Rich inline>{topic.description}</Rich>
          </p>
          {/* The sheet uses the same ids for its anchors, so this lands on the
              formulas for exactly this topic. */}
          <Link className="rail-link" to={`/${subject}/formulas#${topic.id}`}>
            {t.practice.openSheet} →
          </Link>
          <ol className="problem-list">
            {topic.problems.map((problem, i) => (
              <ProblemCard key={problem.id} problem={problem} number={i + 1} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/**
 * One problem, with the hint, the answer and the worked solution each behind
 * its own button.
 *
 * They open separately and in any order on purpose: a student who is stuck
 * wants a nudge, not the answer, and one who has finished wants to check the
 * answer without having the method spelled out. Opening a later one does not
 * open the earlier ones.
 */
function ProblemCard({ problem, number }: { problem: PracticeProblem; number: number }) {
  const { t } = useLanguage();
  const [hint, setHint] = useState(false);
  const [answer, setAnswer] = useState(false);
  const [solution, setSolution] = useState(false);

  return (
    <li className="card problem-card" id={problem.id}>
      <div className="problem-head">
        <span className="problem-number">{t.practice.problem(number)}</span>
        <span className={`pill level-${problem.difficulty}`}>{t.practice.levels[problem.difficulty]}</span>
      </div>

      <div className="problem-text">
        <Rich>{problem.problem}</Rich>
      </div>

      <div className="reveal-row">
        <button type="button" className="button-quiet" aria-expanded={hint} onClick={() => setHint((v) => !v)}>
          <Lightbulb className="icon" size={16} strokeWidth={ICON_STROKE} aria-hidden />
          {hint ? t.practice.hideHint : t.practice.showHint}
        </button>
        <button type="button" className="button-quiet" aria-expanded={answer} onClick={() => setAnswer((v) => !v)}>
          <Check className="icon" size={16} strokeWidth={ICON_STROKE} aria-hidden />
          {answer ? t.practice.hideAnswer : t.practice.showAnswer}
        </button>
        <button type="button" className="button-quiet" aria-expanded={solution} onClick={() => setSolution((v) => !v)}>
          <ListOrdered className="icon" size={16} strokeWidth={ICON_STROKE} aria-hidden />
          {solution ? t.practice.hideSolution : t.practice.showSolution}
        </button>
      </div>

      <div className="reveal-panel reveal-hint" hidden={!hint}>
        <h3>{t.practice.hint}</h3>
        <Rich>{problem.hint}</Rich>
      </div>
      <div className="reveal-panel reveal-answer" hidden={!answer}>
        <h3>{t.practice.answer}</h3>
        <Rich>{problem.answer}</Rich>
      </div>
      <div className="reveal-panel reveal-solution" hidden={!solution}>
        <h3>{t.practice.solution}</h3>
        <Rich>{problem.solution}</Rich>
      </div>
    </li>
  );
}
