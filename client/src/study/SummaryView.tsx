import type { Summary } from "@tilearn/shared";
import { Formula, Rich } from "../components/Rich";
import { useLanguage } from "../i18n";

export function SummaryView({ content }: { content: Summary }) {
  const { t } = useLanguage();
  return (
    <article className="study">
      <h2>{content.title}</h2>
      <div className="prose">
        <Rich>{content.summary}</Rich>
      </div>

      {content.key_formulas.length > 0 && (
        <section>
          <h3>{t.summary.keyFormulas}</h3>
          <div className="formula-grid">
            {content.key_formulas.map((f, i) => (
              <div key={i} className="card formula">
                <span className="formula-name">{f.name}</span>
                <Formula latex={f.latex} />
                <div className="muted small">
                  <Rich>{f.meaning}</Rich>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {content.key_terms.length > 0 && (
        <section>
          <h3>{t.summary.keyTerms}</h3>
          <dl className="terms">
            {content.key_terms.map((term, i) => (
              <div key={i}>
                <dt>{term.term}</dt>
                <dd>
                  <Rich>{term.definition}</Rich>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {content.common_mistakes.length > 0 && (
        <section className="card mistakes">
          <h3>{t.summary.mistakes}</h3>
          <ul>
            {content.common_mistakes.map((m, i) => (
              <li key={i}>
                <Rich>{m}</Rich>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
