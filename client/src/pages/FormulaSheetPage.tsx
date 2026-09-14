import { isSubjectId, subjectText, type SubjectId } from "@tilearn/shared";
import { formulaSheet, type Formula as FormulaEntry, type FormulaTopic } from "@tilearn/shared/formulas";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Formula, Rich } from "../components/Rich";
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
        <button className="button-quiet" onClick={() => window.print()}>
          {t.sheet.print}
        </button>
      </div>

      {topics.length > 0 && <TopicNavigation topics={topics} searching={searching} />}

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
              <FormulaCard key={formula.name} formula={formula} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/**
 * Scrolls to a topic and moves keyboard focus to its heading, so the next Tab
 * continues from there rather than from the table. The section's
 * scroll-margin-top keeps the heading clear of the pinned topics bar.
 */
function jumpToTopic(id: string) {
  const section = document.getElementById(id);
  if (!section) return;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  section.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  // Kept in the address bar so the link can be shared or reloaded, but
  // replaced rather than pushed: jumping around should not fill Back with steps.
  history.replaceState(history.state, "", `#${id}`);
  section.querySelector("h2")?.focus({ preventScroll: true });
}

/**
 * The contents of the sheet, twice. The table sits under the search box and
 * folds away. Once it has scrolled out of view, a slim bar pinned to the top of
 * the screen offers the same list as a drop-down, so a student deep in the
 * sheet can still jump anywhere.
 *
 * Two elements rather than one sticky one: pinning the table itself meant
 * folding it as it stuck, which pulled everything below it up the page and
 * lost the student's place.
 */
function TopicNavigation({ topics, searching }: { topics: FormulaTopic[]; searching: boolean }) {
  // Open on a wide screen; folded on a phone, where the rows would push the
  // first formula off the screen before a student has scrolled at all.
  const [tableOpen, setTableOpen] = useState(() => window.matchMedia("(min-width: 700px)").matches);
  const [barShown, setBarShown] = useState(false);
  const [barOpen, setBarOpen] = useState(false);
  const tableRef = useRef<HTMLDetailsElement>(null);
  const barRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    const observer = new IntersectionObserver(([entry]) => {
      setBarShown(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    observer.observe(table);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!barShown) setBarOpen(false);
  }, [barShown]);

  // An open drop-down covers the formulas, so a click anywhere else or Escape
  // puts it away.
  useEffect(() => {
    if (!barOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!barRef.current?.contains(e.target as Node)) setBarOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setBarOpen(false);
      barRef.current?.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [barOpen]);

  const jump = useCallback((id: string) => {
    setBarOpen(false);
    jumpToTopic(id);
  }, []);

  return (
    <>
      <details ref={tableRef} className="card topic-table" open={tableOpen} onToggle={(e) => setTableOpen(e.currentTarget.open)}>
        <TopicSummary topics={topics} searching={searching} />
        <TopicRows topics={topics} searching={searching} onJump={jump} />
      </details>

      {barShown && (
        <details ref={barRef} className="card topic-table topic-bar" open={barOpen} onToggle={(e) => setBarOpen(e.currentTarget.open)}>
          <TopicSummary topics={topics} searching={searching} />
          <TopicRows topics={topics} searching={searching} onJump={jump} />
        </details>
      )}
    </>
  );
}

function TopicSummary({ topics, searching }: { topics: FormulaTopic[]; searching: boolean }) {
  const { t } = useLanguage();
  const total = topics.reduce((sum, topic) => sum + topic.formulas.length, 0);
  return (
    <summary>
      <span className="topic-table-title">{searching ? t.sheet.topicsWithMatches : t.sheet.topics}</span>
      <span className="muted small">
        {t.sheet.topicCount(topics.length)} · {t.sheet.formulaCount(total)}
      </span>
    </summary>
  );
}

function TopicRows({
  topics,
  searching,
  onJump,
}: {
  topics: FormulaTopic[];
  searching: boolean;
  onJump: (id: string) => void;
}) {
  const { t } = useLanguage();
  function follow(e: MouseEvent<HTMLAnchorElement>, id: string) {
    // Ctrl-, Shift- and middle-clicks keep their usual meaning (new tab, copy).
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onJump(id);
  }

  return (
    <div className="topic-table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">{t.sheet.columnTopic}</th>
            <th scope="col" className="topic-table-covers">
              {t.sheet.columnCovers}
            </th>
            <th scope="col" className="topic-table-count">
              {searching ? t.sheet.columnMatches : t.sheet.columnFormulas}
            </th>
          </tr>
        </thead>
        <tbody>
          {topics.map((topic) => (
            <tr key={topic.id}>
              <td>
                <a href={`#${topic.id}`} onClick={(e) => follow(e, topic.id)}>
                  {topic.name}
                </a>
              </td>
              <td className="topic-table-covers muted small">{topic.description}</td>
              <td className="topic-table-count">{topic.formulas.length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Memoised because the entries never change: while a student types, only the
// cards that newly appear have to run KaTeX.
const FormulaCard = memo(function FormulaCard({ formula }: { formula: FormulaEntry }) {
  // A formula too wide for one grid column gets the whole row. It stays wide
  // once widened: shrinking back on resize could flip between the two forever.
  const [wide, setWide] = useState(false);
  const widen = useCallback(() => setWide(true), []);
  return (
    <div className={wide ? "card formula formula-wide" : "card formula"}>
      <span className="formula-name">{formula.name}</span>
      <Formula latex={formula.latex} onCramped={widen} />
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
    </div>
  );
});
