import type { StudyKind } from "@tilearn/shared";

// Bar widths, in percent, for lines of placeholder text.
const lines = (widths: number[]) => widths.map((w, i) => <i key={i} style={{ width: `${w}%` }} />);
const boxes = (n: number) => Array.from({ length: n }, (_, i) => <div key={i} className="sk-box" />);

function question(key: number) {
  return (
    <div key={key} className="sk-question">
      <i style={{ width: "68%" }} />
      {[0, 1, 2, 3].map((o) => (
        <i key={o} className="sk-option" />
      ))}
    </div>
  );
}

/**
 * The shape of a summary, overview, quiz or exam before it is made, drawn in
 * grey behind the button that makes it. Deliberately empty of words and
 * formulas: see .skeleton in styles.css.
 */
export function StudySkeleton({ kind }: { kind: StudyKind }) {
  return (
    <div className="skeleton" aria-hidden>
      {kind === "summary" && (
        <>
          <i className="sk-heading" />
          {lines([100, 94, 71])}
          <i className="sk-subheading" />
          {lines([98, 88, 60])}
          <i className="sk-subheading" />
          <div className="sk-grid">{boxes(3)}</div>
          <div className="sk-callout" />
        </>
      )}
      {kind === "overview" && (
        <>
          <i className="sk-heading" />
          {lines([96, 80])}
          <i className="sk-subheading" />
          <div className="sk-grid">{boxes(4)}</div>
          <i className="sk-subheading" />
          {lines([90, 76, 84])}
        </>
      )}
      {kind === "quiz" && (
        <>
          <i className="sk-heading" />
          {[0, 1].map(question)}
        </>
      )}
      {kind === "exam" && (
        <>
          <div className="sk-question">{lines([45, 70, 30])}</div>
          <div className="sk-question">
            {lines([92, 84, 58])}
            <div className="sk-callout" />
          </div>
        </>
      )}
    </div>
  );
}
