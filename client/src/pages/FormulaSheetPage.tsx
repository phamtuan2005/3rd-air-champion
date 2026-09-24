import { isSubjectId, subjectText, type SubjectId } from "@tilearn/shared";
import { englishNames, formulaSheet, type Formula as FormulaEntry } from "@tilearn/shared/formulas";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { FormulaExplanation } from "../components/FormulaExplanation";
import { Formula, Rich } from "../components/Rich";
import { TopicNavigation } from "../components/TopicNavigation";
import { matchFormulas } from "../formulaSearch";
import { useLanguage } from "../i18n";

export default function FormulaSheetPage() {
  const { subject } = useParams();
  if (!isSubjectId(subject)) return <Navigate to="/" replace />;
  return <FormulaSheet key={subject} subject={subject} />;
}

function FormulaSheet({ subject }: { subject: SubjectId }) {
  const { language, t } = useLanguage();
  const info = subjectText(subject, language);
  const sheet = useMemo(() => formulaSheet(subject, language), [subject, language]);
  // Explanations are saved under the English name in both languages, so the
  // German sheet needs the English name of whatever the student tapped.
  const english = useMemo(() => englishNames(subject, language), [subject, language]);
  const [query, setQuery] = useState("");
  // Typing stays responsive while a few hundred formulas re-render behind it.
  const deferredQuery = useDeferredValue(query);
  // Searches the sheet in the language it is shown in, so "Halbwertszeit" finds
  // the half-life on the German sheet.
  const topics = matchFormulas(sheet, deferredQuery);
  const searching = deferredQuery.trim().length > 0;
  const count = topics.reduce((sum, topic) => sum + topic.formulas.length, 0);

  // This page is loaded lazily, so a link straight to a topic (…/formulas#optics)
  // arrives before the topic exists and the browser gives up on scrolling to it.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <div className={`subject-${subject} formula-sheet`}>
      <nav className="crumbs">
        <Link to="/">{t.subjects}</Link> / <Link to={`/${subject}`}>{info.name}</Link>
      </nav>
      <h1 className="subject-heading">{t.sheet.title(info.name)}</h1>
      <p className="lede">{t.sheet.lede}</p>

      <div className="sheet-tools">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.sheet.searchPlaceholder}
          aria-label={t.sheet.searchLabel}
        />
        <Link className="button-quiet" to={`/${subject}/flashcards`}>
          {t.flashcards.open}
        </Link>
        <button className="button-quiet" onClick={() => window.print()}>
          {t.sheet.print}
        </button>
      </div>

      {topics.length > 0 && (
        <TopicNavigation
          topics={topics.map((topic) => ({ id: topic.id, name: topic.name, description: topic.description, count: topic.formulas.length }))}
          title={searching ? t.sheet.topicsWithMatches : t.sheet.topics}
          summary={`${t.sheet.topicCount(topics.length)} · ${t.sheet.formulaCount(count)}`}
          countHeading={searching ? t.sheet.columnMatches : t.sheet.columnFormulas}
        />
      )}

      {searching && (
        <p className="muted small" aria-live="polite">
          {count === 0
            ? t.sheet.noMatch(deferredQuery.trim())
            : t.sheet.found(count)}
        </p>
      )}

      {topics.map((topic) => (
        <section key={topic.id} id={topic.id} className="formula-topic">
          <h2 tabIndex={-1}>{topic.name}</h2>
          <p className="muted">
            <Rich inline>{topic.description}</Rich>
          </p>
          <div className="formula-grid">
            {topic.formulas.map((formula) => (
              <FormulaCard
                key={formula.name}
                formula={formula}
                subject={subject}
                topicId={topic.id}
                englishName={english.get(`${topic.id}/${formula.name}`) ?? formula.name}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// Memoised because the entries never change: while a student types, only the
// cards that newly appear have to run KaTeX.
const FormulaCard = memo(function FormulaCard({
  formula,
  subject,
  topicId,
  englishName,
}: {
  formula: FormulaEntry;
  subject: SubjectId;
  topicId: string;
  englishName: string;
}) {
  const { t } = useLanguage();
  // A formula too wide for one grid column gets the whole row. It stays wide
  // once widened: shrinking back on resize could flip between the two forever.
  const [wide, setWide] = useState(false);
  const widen = useCallback(() => setWide(true), []);
  // Knowing a formula is not the same as understanding it, so tapping one opens
  // where it comes from, what every symbol does and what it says in practice.
  // The symbols and the note stay visible either way: they are the sheet, and
  // they cost nothing to show.
  const [open, setOpen] = useState(false);
  return (
    <div className={wide ? "card formula formula-wide" : "card formula"}>
      <div className="formula-head">
        <span className="formula-name">{formula.name}</span>
        <Formula latex={formula.latex} onCramped={widen} />
        <button type="button" className="formula-open" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? t.sheet.hideExplanation : t.sheet.explanation}
        </button>
      </div>
      {formula.symbols && (
        <div className="muted small">
          <Rich>{formula.symbols}</Rich>
        </div>
      )}
      {formula.note && (
        <div className="formula-note small">
          <Rich>{formula.note}</Rich>
        </div>
      )}
      {open && <FormulaExplanation subject={subject} topicId={topicId} englishName={englishName} />}
    </div>
  );
});
