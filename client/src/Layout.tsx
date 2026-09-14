import { LANGUAGES } from "@tilearn/shared";
import { Link, Outlet } from "react-router-dom";
import { BackToTop } from "./components/BackToTop";
import { useLanguage } from "./i18n";

const MESSAGE_NAMES = { en: "English", de: "Deutsch" } as const;

export function Layout() {
  const { language, setLanguage, t } = useLanguage();
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden>
            Ti
          </span>
          TiLearn
        </Link>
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
        <Outlet />
      </main>
      <BackToTop />
    </div>
  );
}
