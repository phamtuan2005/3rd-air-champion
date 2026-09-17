import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { useLanguage } from "../i18n";

/** One row of the contents: a topic on the page, found by its section id. */
export interface TopicEntry {
  id: string;
  name: string;
  description: string;
  /** Formulas on the formula sheet, problems on the practice page. */
  count: number;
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
 * The contents of a long page, twice. The table sits under the page's tools and
 * folds away. Once it has scrolled out of view, a slim bar pinned to the top of
 * the screen offers the same list as a drop-down, so a student deep in the
 * page can still jump anywhere.
 *
 * Two elements rather than one sticky one: pinning the table itself meant
 * folding it as it stuck, which pulled everything below it up the page and
 * lost the student's place.
 *
 * Shared by the formula sheet and the practice page, which each say what the
 * rows count. It started on the formula sheet; the practice page got its own
 * once the problems for all three subjects made it just as long to scroll.
 */
export function TopicNavigation({
  topics,
  title,
  summary,
  countHeading,
}: {
  topics: TopicEntry[];
  title: string;
  /** What the folded header says, e.g. "8 topics · 48 problems". */
  summary: string;
  countHeading: string;
}) {
  // Open on a wide screen; folded on a phone, where the rows would push the
  // first entry off the screen before a student has scrolled at all.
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

  // An open drop-down covers the page, so a click anywhere else or Escape puts
  // it away.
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

  const header = (
    <summary>
      <span className="topic-table-title">{title}</span>
      <span className="muted small">{summary}</span>
    </summary>
  );

  return (
    <>
      <details ref={tableRef} className="card topic-table" open={tableOpen} onToggle={(e) => setTableOpen(e.currentTarget.open)}>
        {header}
        <TopicRows topics={topics} countHeading={countHeading} onJump={jump} />
      </details>

      {barShown && (
        <details ref={barRef} className="card topic-table topic-bar" open={barOpen} onToggle={(e) => setBarOpen(e.currentTarget.open)}>
          {header}
          <TopicRows topics={topics} countHeading={countHeading} onJump={jump} />
        </details>
      )}
    </>
  );
}

function TopicRows({
  topics,
  countHeading,
  onJump,
}: {
  topics: TopicEntry[];
  countHeading: string;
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
              {countHeading}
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
              <td className="topic-table-count">{topic.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
