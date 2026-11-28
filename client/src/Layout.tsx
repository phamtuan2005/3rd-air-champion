import { LANGUAGES } from "@tilearn/shared";
import { Link, Outlet } from "react-router-dom";
import { BackToTop } from "./components/BackToTop";
import { Backdrop } from "./components/Backdrop";
import { Logo } from "./components/Logo";
import { TopNav } from "./components/TopNav";
import { FocusBar, FocusProvider, FocusSummary, useFocus } from "./focus";
import { useLanguage } from "./i18n";

const MESSAGE_NAMES = { en: "English", de: "Deutsch" } as const;

export function Layout() {
  return (
    <FocusProvider>
      <Frame />
    </FocusProvider>
  );
}

function Frame() {
  const { language, setLanguage, t } = useLanguage();
  const { session } = useFocus();
  return (
    // focus-on hides the ways off the page (crumbs, tabs, the rail) in styles.css.
    <div className={session ? "app focus-on" : "app"}>
      <Backdrop />
      <header className="topbar">
        <div className="topbar-start">
          {session ? (
            // The logo stays for recognition but stops being a link home.
            <span className="brand">
              <Logo />
              <span className="brand-name">TiLearn</span>
            </span>
          ) : (
            <Link to="/" className="brand" aria-label="TiLearn">
              <Logo />
              <span className="brand-name">TiLearn</span>
            </Link>
          )}
          {session ? <FocusBar /> : <TopNav />}
        </div>
        <div className="segmented language-switch" role="group" aria-label={t.languageSwitch}>
          {LANGUAGES.map((l) => (
            <button
              key={l}
              type="button"
              lang={l}
              className={l === language ? "active" : ""}
              aria-pressed={l === language}
              // Each button names its language in that language, so a student
              // who cannot read the current one still finds their own. The
              // label matters for screen readers, which would read "EN" as letters.
              aria-label={MESSAGE_NAMES[l]}
              title={MESSAGE_NAMES[l]}
              onClick={() => setLanguage(l)}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </header>
      <main className="page">
        <FocusSummary />
        <Outlet />
      </main>
      <BackToTop />
    </div>
  );
}
