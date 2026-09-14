import { scoreExam, type Exam } from "@tilearn/shared";
import { useEffect, useState } from "react";
import { Rich } from "../components/Rich";
import { useLanguage } from "../i18n";

export function ExamView({ exam }: { exam: Exam }) {
  const { t } = useLanguage();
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
    return <p className="notice">{t.exam.empty}</p>;
  }

  return (
    <article className="study">
      <div className="card exam-cover">
        <h2>{exam.title}</h2>
        <p className="exam-facts">
          <span>{t.exam.minutes(exam.duration_minutes)}</span>
          <span>{t.exam.questions(exam.questions.length)}</span>
          <span>{t.exam.marks(totalMarks)}</span>
        </p>
        <Rich>{exam.instructions}</Rich>
        <Timer minutes={exam.duration_minutes} />
        <p className="muted small">{t.exam.onPaperFirst}</p>
      </div>

      <ol className="questions">
        {exam.questions.map((q, qi) => {
          const earned = q.mark_scheme.reduce((sum, p, pi) => sum + (awarded[qi][pi] ? p.marks : 0), 0);
          return (
            <li key={qi} className="card question">
              <div className="question-head">
                <span className="question-number">{t.quiz.question(qi + 1)}</span>
                <span className="pill">{q.topic}</span>
                <span className="marks">{t.exam.markCount(q.marks)}</span>
              </div>
              <Rich>{q.prompt}</Rich>

              <button className="button-quiet" onClick={() => toggleRevealed(qi)} aria-expanded={revealed[qi]}>
                {revealed[qi] ? t.exam.hideScheme : t.exam.markMyAnswer}
              </button>

              {revealed[qi] && (
                <div className="mark-scheme">
                  <h4>
                    {t.exam.markScheme} <span className="muted">· {t.exam.gaveYourself(earned, q.marks)}</span>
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
                    <summary>{t.exam.workedSolution}</summary>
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
          <span>{t.exam.soFar(Math.round((scored / totalMarks) * 100))}</span>
        </div>
      )}
    </article>
  );
}

function Timer({ minutes }: { minutes: number }) {
  const { t } = useLanguage();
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
        {t.exam.startTimer(minutes)}
      </button>
    );
  }

  const left = Math.max(0, Math.round((endsAt - now) / 1000));
  const label = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <div className={`timer ${left === 0 ? "timer-done" : ""}`} role="timer" aria-live={left === 0 ? "assertive" : "off"}>
      {left === 0 ? t.exam.timeUp : t.exam.timeLeft(label)}
      <button className="button-quiet" onClick={() => setEndsAt(null)}>
        {t.exam.stop}
      </button>
    </div>
  );
}
