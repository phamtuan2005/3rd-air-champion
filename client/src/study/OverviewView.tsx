import type { Overview } from "@tilearn/shared";
import { Rich } from "../components/Rich";

const WEIGHT_LABELS = { low: "Comes up rarely", medium: "Comes up often", high: "Exam favourite" } as const;

export function OverviewView({ content }: { content: Overview }) {
  return (
    <article className="study">
      <h2>{content.title}</h2>
      <div className="callout">
        <Rich>{content.big_picture}</Rich>
      </div>

      {content.prerequisites.length > 0 && (
        <section>
          <h3>Know these first</h3>
          <div className="chips">
            {content.prerequisites.map((p, i) => (
              <span key={i} className="pill">
                {p}
              </span>
            ))}
          </div>
        </section>
      )}

      <section>
        <h3>Topics</h3>
        <div className="topic-grid">
          {content.topics.map((t, i) => (
            <div key={i} className="card topic">
              <div className="topic-head">
                <h4>{t.name}</h4>
                <span className={`weight weight-${t.exam_weight}`}>{WEIGHT_LABELS[t.exam_weight]}</span>
              </div>
              <Rich>{t.description}</Rich>
              <ul>
                {t.key_points.map((p, j) => (
                  <li key={j}>
                    <Rich inline>{p}</Rich>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {content.connections.length > 0 && (
        <section>
          <h3>How it connects</h3>
          <ul>
            {content.connections.map((c, i) => (
              <li key={i}>
                <Rich inline>{c}</Rich>
              </li>
            ))}
          </ul>
        </section>
      )}

      {content.revision_order.length > 0 && (
        <section>
          <h3>Revise in this order</h3>
          <ol className="steps">
            {content.revision_order.map((s, i) => (
              <li key={i}>
                <strong>{s.step}</strong>
                <span className="muted"> — {s.why}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </article>
  );
}
