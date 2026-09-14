import type { Overview } from "@tilearn/shared";
import { Rich } from "../components/Rich";
import { useLanguage } from "../i18n";

export function OverviewView({ content }: { content: Overview }) {
  const { t } = useLanguage();
  return (
    <article className="study">
      <h2>{content.title}</h2>
      <div className="callout">
        <Rich>{content.big_picture}</Rich>
      </div>

      {content.prerequisites.length > 0 && (
        <section>
          <h3>{t.overview.knowFirst}</h3>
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
        <h3>{t.overview.topics}</h3>
        <div className="topic-grid">
          {content.topics.map((topic, i) => (
            <div key={i} className="card topic">
              <div className="topic-head">
                <h4>{topic.name}</h4>
                <span className={`weight weight-${topic.exam_weight}`}>{t.overview.weight[topic.exam_weight]}</span>
              </div>
              <Rich>{topic.description}</Rich>
              <ul>
                {topic.key_points.map((p, j) => (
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
          <h3>{t.overview.connections}</h3>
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
          <h3>{t.overview.order}</h3>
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
