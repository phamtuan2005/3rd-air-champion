import { useEffect, useState } from "react";
import { useLanguage } from "../i18n";

// Formula sheets, mock exams and summaries all run long, so the arrow lives in
// the layout and shows on every page once there is somewhere to go back to.
const SHOW_AFTER_PX = 400;

export function BackToTop() {
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const update = () => setVisible(window.scrollY > SHOW_AFTER_PX);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  function goToTop() {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    // Leave the topic in the address bar behind, or a reload would jump back
    // down to it.
    if (window.location.hash) history.replaceState(history.state, "", window.location.pathname + window.location.search);
  }

  if (!visible) return null;
  return (
    <button type="button" className="back-to-top" onClick={goToTop} aria-label={t.backToTop} title={t.backToTopShort}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M5 15l7-7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
