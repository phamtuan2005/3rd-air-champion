import { scoreExam, type Exam } from "@tilearn/shared";
import { useEffect, useState } from "react";
import { Rich } from "../components/Rich";

export function ExamView({ exam }: { exam: Exam }) {
  const [revealed, setRevealed] = useState<boolean[]>(() => exam.questions.map(() => false));
  const [awarded, setAwarded] = useState<boolean[][]>(() => exam.questions.map((q) => q.mark_scheme.map(() => false)));
  const totalMarks = exam.questions.reduce((sum, q) => sum + q.marks, 0);
  const { scored } = scoreExam(exam, awarded);
  const markedAny = revealed.some(Boolean);

  function toggleRevealed(qi: number) {
    setRevealed((current) => current.map((r, i) => (i === qi ? !r : r)));
  }

  function toggleAwarded(qi: number, pi: number) {
    setAwarded((current) => current.map((points, i) => (i === qi ? points.map((p, j) => (j === pi ? !p : p)) : points)));
  }

  if (exam.questions.length === 0) {
    return <p className="notice">This exam came back without usable questions. Make a new one.</p>;
  }

  return (
    <article className="study">
      <div className="card exam-cover">
        <h2>{exam.title}</h2>
        <p className="exam-facts">
          <span>{exam.duration_minutes} minutes</span>
          <span>{exam.questions.length} questions</span>
          <span>{totalMarks} marks</span>
        </p>
        <Rich>{exam.instructions}</Rich>
        <Timer minutes={exam.duration_minutes} />
        <p className="muted small">
          Write your answers on paper first. Then open each mark scheme and tick the points you earned — TiLearn adds them up.
        </p>
      </div>

      <ol className="questions">
        {exam.questions.map((q, qi) => {
          const earned = q.mark_scheme.reduce((sum, p, pi) => sum + (awarded[qi][pi] ? p.marks : 0), 0);
          return (
            <li key={qi} className="card question">
              <div className="question-head">
                <span className="question-number">Question {qi + 1}</span>
                <span className="pill">{q.topic}</span>
                <span className="marks">
                  [{q.marks} {q.marks === 1 ? "mark" : "marks"}]
                </span>
              </div>
              <Rich>{q.prompt}</Rich>

              <button className="button-quiet" onClick={() => toggleRevealed(qi)} aria-expanded={revealed[qi]}>
                {revealed[qi] ? "Hide mark scheme" : "Mark my answer"}
              </button>

              {revealed[qi] && (
                <div className="mark-scheme">
                  <h4>
                    Mark scheme <span className="muted">· you gave yourself {earned} of {q.marks}</span>
                  </h4>
                  <ul>
                    {q.mark_scheme.map((point, pi) => (
                      <li key={pi}>
                        <label className="mark-point">
                          <input type="checkbox" checked={awarded[qi][pi]} onChange={() => toggleAwarded(qi, pi)} />
                          <span className="mark-value">{point.marks}</span>
                          <Rich inline>{point.point}</Rich>
                        </label>
                      </li>
                    ))}
                  </ul>
                  <details>
                    <summary>Worked solution</summary>
                    <div className="prose">
                      <Rich>{q.worked_solution}</Rich>
                    </div>
                  </details>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {markedAny && (
        <div className="card score">
          <span className="score-number">
            {scored}/{totalMarks}
          </span>
          <span>
            {Math.round((scored / totalMarks) * 100)}% from the questions you have marked so far.
          </span>
        </div>
      )}
    </article>
  );
}

function Timer({ minutes }: { minutes: number }) {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [endsAt]);

  if (endsAt === null) {
    return (
      <button className="button" onClick={() => { setNow(Date.now()); setEndsAt(Date.now() + minutes * 60_000); }}>
        Start the {minutes}-minute timer
      </button>
    );
  }

  const left = Math.max(0, Math.round((endsAt - now) / 1000));
  const label = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <div className={`timer ${left === 0 ? "timer-done" : ""}`} role="timer" aria-live={left === 0 ? "assertive" : "off"}>
      {left === 0 ? "Time is up. Finish your sentence, then mark your paper." : `${label} left`}
      <button className="button-quiet" onClick={() => setEndsAt(null)}>
        Stop
      </button>
    </div>
  );
}
