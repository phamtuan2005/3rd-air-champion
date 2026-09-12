import type { Summary } from "@tilearn/shared";
import { Formula, Rich } from "../components/Rich";

export function SummaryView({ content }: { content: Summary }) {
  return (
    <article className="study">
      <h2>{content.title}</h2>
      <div className="prose">
        <Rich>{content.summary}</Rich>
      </div>

      {content.key_formulas.length > 0 && (
        <section>
          <h3>Key formulas</h3>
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
          <h3>Key terms</h3>
          <dl className="terms">
            {content.key_terms.map((t, i) => (
              <div key={i}>
                <dt>{t.term}</dt>
                <dd>
                  <Rich>{t.definition}</Rich>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {content.common_mistakes.length > 0 && (
        <section className="card mistakes">
          <h3>Mistakes to avoid</h3>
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
