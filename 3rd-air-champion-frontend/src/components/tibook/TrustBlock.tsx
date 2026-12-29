import { useTiBookTheme } from "../../contexts/TiBookThemeContext";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";
import { TRUST_LABEL, TRUST_LINES, TRUST_REVIEW } from "../../util/tibookTrust";
import { GUIDE_PAGES, guideHref } from "../../util/tibookSite";
import { GUIDE_LABELS, PAGE_LANG_TAGS, isChineseOnly } from "../../util/tibookRoomPage";

// Why a guest who found TiBook cold can trust it, first thing under the nav in
// both layouts (Anh-Tuan, 2026-12-29: "above the fold on /book", "do not bury
// in footer"). The same sentences as the room pages and llms.txt, from
// util/tibookTrust.
//
// It scrolls away with the rooms rather than sticking: a guest reads it once,
// and the calendar needs the height after that.
//
// Under it, folded, the links to the guide pages. TiBook linked to none of
// them except in its <noscript>, so neither a guest nor a crawler that runs
// the page could get there from here. A <details> rather than a sheet of our
// own: the links are in the page whether it is open or not. They are plain
// links because those pages are the backend's, not routes of this app.
const TrustBlock = () => {
  const { theme } = useTiBookTheme();
  const { t, lang } = useTiBookLang();

  return (
    <section aria-label={t(TRUST_LABEL)} className={`tibook-type shrink-0 border-b px-4 py-2 ${theme.bandBorder} ${theme.bandBg}`}>
      <ul className="flex flex-col gap-0.5">
        {TRUST_LINES.map((line) => (
          <li key={line} className={`flex items-start gap-1.5 text-xs font-semibold leading-tight ${theme.bandText}`}>
            <span aria-hidden>✓</span>
            <span>{t(line)}</span>
          </li>
        ))}
      </ul>
      <p className={`mt-1 text-xs leading-tight ${theme.surfaceMuted}`}>
        {/* The guest's own words, so never translated. */}
        <span lang="en" className="italic">“{TRUST_REVIEW.quote}”</span> — {t(TRUST_REVIEW.by)}
      </p>
      <details className="mt-1">
        <summary className={`cursor-pointer text-xs font-semibold leading-tight ${theme.textPrimary}`}>{t("Which room fits your stay")}</summary>
        <ul className="flex flex-col gap-1.5 py-1.5">
          {GUIDE_PAGES.map((g) => (
            <li key={g.key}>
              <a href={guideHref("", g.key, lang)} className={`text-xs underline underline-offset-2 ${theme.textPrimary}`}>
                {isChineseOnly(g.key) ? <span lang={PAGE_LANG_TAGS.zh}>{GUIDE_LABELS[g.key]}</span> : t(GUIDE_LABELS[g.key])}
              </a>
            </li>
          ))}
          <li>
            <a href={lang === "en" ? "/rooms" : `/rooms?lang=${lang}`} className={`text-xs underline underline-offset-2 ${theme.textPrimary}`}>
              {t("The rooms at TT House")}
            </a>
          </li>
        </ul>
      </details>
    </section>
  );
};

export default TrustBlock;
