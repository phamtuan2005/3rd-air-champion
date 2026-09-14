import { SUBJECT_IDS, subjectText } from "@tilearn/shared";
import { Link } from "react-router-dom";
import { useLanguage } from "../i18n";

export function Home() {
  const { language, t } = useLanguage();
  return (
    <>
      <section className="hero">
        <h1>{t.home.title}</h1>
        <p className="lede">{t.home.lede}</p>
      </section>

      <div className="subject-grid">
        {SUBJECT_IDS.map((id) => {
          const subject = subjectText(id, language);
          return (
            <Link key={id} to={`/${id}`} className={`subject-card subject-${id}`}>
              <span className="subject-name">{subject.name}</span>
              <span className="subject-tagline">{subject.tagline}</span>
            </Link>
          );
        })}
      </div>
    </>
  );
}
