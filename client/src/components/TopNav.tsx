import { SUBJECT_IDS, hasSubject, subjectText, type Material, type NoteFolder } from "@tilearn/shared";
import { BookOpen, ChevronDown, Clock, Crosshair, Folder, GalleryVerticalEnd, NotebookPen, Sigma, Target } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../api";
import { useLanguage } from "../i18n";
import { ICON_STROKE, SUBJECT_ICONS, WORKSPACE_ICON } from "../icons";
import { PRACTICE_PROBLEM_COUNTS } from "../labels";
import { continueWith, newestFirst, readOpened } from "../lastOpened";
import { folderOrder, notesOrder, workspaceLink } from "../notes";

type MenuId = "subjects" | "notes" | "recent";

const LATEST_NOTES = 5;
const RECENT_MATERIALS = 5;

/**
 * Subjects, Notes and Recent menus beside the logo. The home page had grown
 * long enough that reaching a folder or last week's upload meant scrolling
 * past everything else; these get there from any page in two clicks.
 *
 * A disclosure per menu (a button that shows a panel of ordinary links)
 * rather than an ARIA menu: every item is a link, so the browser's own
 * keyboard and screen reader handling already does the right thing.
 */
export function TopNav() {
  const { t } = useLanguage();
  const [open, setOpen] = useState<MenuId | null>(null);
  const location = useLocation();
  const navRef = useRef<HTMLElement>(null);

  // Any navigation closes the menu, including following a link inside it.
  useEffect(() => setOpen(null), [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!navRef.current?.contains(e.target as Node)) setOpen(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(null);
      navRef.current?.querySelector<HTMLButtonElement>(`[aria-controls="nav-${open}"]`)?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const toggle = (id: MenuId) => setOpen((current) => (current === id ? null : id));
  const menus: { id: MenuId; label: string; icon: ReactNode }[] = [
    { id: "subjects", label: t.nav.subjects, icon: <BookOpen size={17} strokeWidth={ICON_STROKE} aria-hidden /> },
    { id: "notes", label: t.nav.notes, icon: <WORKSPACE_ICON size={17} strokeWidth={ICON_STROKE} aria-hidden /> },
    { id: "recent", label: t.nav.recent, icon: <Clock size={17} strokeWidth={ICON_STROKE} aria-hidden /> },
  ];

  return (
    <nav className="topnav" aria-label={t.nav.label} ref={navRef}>
      {menus.map(({ id, label, icon }) => (
        <div key={id} className="topnav-item">
          <button
            type="button"
            className={`topnav-button${open === id ? " open" : ""}`}
            aria-expanded={open === id}
            aria-controls={`nav-${id}`}
            onClick={() => toggle(id)}
          >
            {icon}
            <span className="topnav-label">{label}</span>
            <ChevronDown className="topnav-chevron" size={15} strokeWidth={ICON_STROKE} aria-hidden />
          </button>
          {open === id && (
            <div id={`nav-${id}`} className={`topnav-panel topnav-panel-${id}`}>
              {id === "subjects" && <SubjectsPanel />}
              {id === "notes" && <NotesPanel />}
              {id === "recent" && <RecentPanel />}
            </div>
          )}
        </div>
      ))}
      {/* A page rather than a menu: focus mode is somewhere you go, not a list to pick from. */}
      <div className="topnav-item">
        <Link to="/focus" className="topnav-button">
          <Crosshair size={17} strokeWidth={ICON_STROKE} aria-hidden />
          <span className="topnav-label">{t.focusPage.nav}</span>
        </Link>
      </div>
    </nav>
  );
}

function SubjectsPanel() {
  const { language, t } = useLanguage();
  return (
    <ul className="topnav-subjects">
      {SUBJECT_IDS.map((id) => {
        const Icon = SUBJECT_ICONS[id];
        const name = subjectText(id, language).name;
        return (
          <li key={id} className={`subject-${id}`}>
            <Link className="topnav-subject" to={`/${id}`}>
              <Icon className="icon" size={20} strokeWidth={ICON_STROKE} aria-hidden />
              {name}
            </Link>
            <div className="topnav-sublinks">
              <Link to={`/${id}/formulas`}>
                <Sigma size={14} strokeWidth={ICON_STROKE} aria-hidden /> {t.nav.formulaSheet}
              </Link>
              {/* Only where there is something to practise, like the subject page. */}
              {PRACTICE_PROBLEM_COUNTS[id] > 0 && (
                <Link to={`/${id}/practice`}>
                  <Target size={14} strokeWidth={ICON_STROKE} aria-hidden /> {t.nav.practice}
                </Link>
              )}
              <Link to={`/${id}/flashcards`}>
                <GalleryVerticalEnd size={14} strokeWidth={ICON_STROKE} aria-hidden /> {t.nav.flashcards}
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Loaded each time a menu opens rather than once, so a folder made or a note
 * added a moment ago is already in it. The server is local and the lists are
 * small, so there is nothing worth caching.
 */
function useLibrary() {
  const [library, setLibrary] = useState<{ materials: Material[]; folders: NoteFolder[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([api.allMaterials(), api.folders()]).then(
      ([materials, folders]) => live && setLibrary({ materials, folders }),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, []);
  return { library, error };
}

function NotesPanel() {
  const { t } = useLanguage();
  const { library, error } = useLibrary();
  if (error) return <p className="topnav-note">{error}</p>;
  if (!library) return <p className="topnav-note muted">{t.loading}</p>;

  const documents = library.materials.filter((m) => !hasSubject(m));
  const count = (folderId: string) => documents.filter((m) => m.folderId === folderId).length;
  return (
    <>
      <Link className="topnav-row topnav-strong" to="/?folder=all">
        <NotebookPen size={17} strokeWidth={ICON_STROKE} aria-hidden />
        <span>{documents.length ? t.nav.allNotes : t.nav.addNotes}</span>
        {documents.length > 0 && <span className="folder-count">{documents.length}</span>}
      </Link>
      {library.folders.length > 0 && (
        <>
          <h3 className="topnav-heading">{t.nav.folders}</h3>
          <ul className="topnav-list">
            {folderOrder(library.folders, t.locale).map((f) => (
              <li key={f.id}>
                <Link className="topnav-row" to={`/?folder=${f.id}`}>
                  <Folder size={16} strokeWidth={ICON_STROKE} aria-hidden />
                  <span className="topnav-title">{f.name}</span>
                  <span className="folder-count">{count(f.id)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="topnav-heading">{t.nav.latestNotes}</h3>
      {documents.length === 0 ? (
        <p className="topnav-note muted">{t.nav.noNotes}</p>
      ) : (
        <ul className="topnav-list">
          {notesOrder(documents)
            .slice(0, LATEST_NOTES)
            .map((m) => (
              <li key={m.id}>
                <Link className="topnav-row" to={workspaceLink(m)}>
                  <span className="topnav-title">{m.title}</span>
                </Link>
              </li>
            ))}
        </ul>
      )}
    </>
  );
}

function RecentPanel() {
  const { language, t } = useLanguage();
  const { library, error } = useLibrary();
  if (error) return <p className="topnav-note">{error}</p>;
  if (!library) return <p className="topnav-note muted">{t.loading}</p>;

  const materials = library.materials.filter(hasSubject);
  if (materials.length === 0) return <p className="topnav-note muted">{t.nav.nothingRecent}</p>;
  const next = continueWith(materials, readOpened());
  return (
    <>
      {next?.resumed && (
        <Link className={`topnav-continue subject-${next.material.subject}`} to={`/${next.material.subject}/${next.material.id}/${next.kind}`}>
          <span className="topnav-heading">{t.nav.pickUp}</span>
          <strong className="topnav-title">{next.material.title}</strong>
          <span className="small">{t.home.backTo[next.kind]} →</span>
        </Link>
      )}
      <h3 className="topnav-heading">{t.nav.recentlyAdded}</h3>
      <ul className="topnav-list">
        {newestFirst(materials)
          .slice(0, RECENT_MATERIALS)
          .map((m) => {
            const Icon = SUBJECT_ICONS[m.subject];
            return (
              <li key={m.id} className={`subject-${m.subject}`}>
                <Link className="topnav-row" to={`/${m.subject}/${m.id}`}>
                  <Icon className="icon" size={16} strokeWidth={ICON_STROKE} aria-hidden />
                  <span className="topnav-title">{m.title}</span>
                  <span className="topnav-meta">{subjectText(m.subject, language).name}</span>
                </Link>
              </li>
            );
          })}
      </ul>
    </>
  );
}
