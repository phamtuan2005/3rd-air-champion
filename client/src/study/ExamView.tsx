import { scoreExam, type Exam } from "@tilearn/shared";
import { useEffect, useMemo, useState } from "react";
import { forgetAttempt, loadExamAttempt, saveAttempt } from "../attempts";
import { Rich } from "../components/Rich";
import { useFocus } from "../focus";
import { useLanguage } from "../i18n";

export function ExamView({ exam, attemptId }: { exam: Exam; attemptId: string }) {
  const { t } = useLanguage();
  const { session, start } = useFocus();
  // Sitting it as a real exam: the mark schemes stay shut, because peeking at
  // question 1's while still writing question 3 is exactly what the real
  // paper doesn't allow. They open when the exam mode ends, by hand-in or time.
  const sitting = session?.kind === "exam";
  // Read once, on mount — see QuizView for why.
  const saved = useMemo(() => loadExamAttempt(attemptId, exam), [attemptId, exam]);
  const [revealed, setRevealed] = useState<boolean[]>(() => saved?.revealed ?? exam.questions.map(() => false));
  const [awarded, setAwarded] = useState<boolean[][]>(
    () => saved?.awarded ?? exam.questions.map((q) => q.mark_scheme.map(() => false)),
  );
  // The clock lives up here rather than inside Timer so that it can be saved
  // with the rest. Marking a whole paper takes longer than one sitting, and a
  // refresh used to restart the exam with the timer back at the beginning.
  const [endsAt, setEndsAt] = useState<number | null>(() => saved?.endsAt ?? null);
  const [resumed, setResumed] = useState(() => saved !== null);
  const totalMarks = exam.questions.reduce((sum, q) => sum + q.marks, 0);
  const { scored } = scoreExam(exam, awarded);
  const markedAny = revealed.some(Boolean);

  useEffect(() => {
    const touched = endsAt !== null || revealed.some(Boolean) || awarded.some((points) => points.some(Boolean));
    if (touched) saveAttempt(attemptId, { revealed, awarded, endsAt });
    else forgetAttempt(attemptId);
  }, [attemptId, revealed, awarded, endsAt]);

  function toggleRevealed(qi: number) {
    setResumed(false);
    setRevealed((current) => current.map((r, i) => (i === qi ? !r : r)));
  }

  function toggleAwarded(qi: number, pi: number) {
    setResumed(false);
    setAwarded((current) => current.map((points, i) => (i === qi ? points.map((p, j) => (j === pi ? !p : p)) : points)));
  }

  function sitExam() {
    // A clock already running from earlier carries on rather than starting
    // over: sitting it for real must not be a way to win back time.
    const ends = endsAt !== null && endsAt > Date.now() ? endsAt : Date.now() + exam.duration_minutes * 60_000;
    setEndsAt(ends);
    setResumed(false);
    start("exam", ends);
  }

  function startFresh() {
    setRevealed(exam.questions.map(() => false));
    setAwarded(exam.questions.map((q) => q.mark_scheme.map(() => false)));
    setEndsAt(null);
    setResumed(false);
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
        {/* While sitting it the clock lives in the exam-mode bar, which stays
            in view; two clocks a second apart looked like neither was right. */}
        {!sitting && <Timer minutes={exam.duration_minutes} endsAt={endsAt} onEndsAt={setEndsAt} />}
        {!session && (
          <div className="exam-mode-start">
            <button className="button" onClick={sitExam}>
              {t.focus.examStart(exam.duration_minutes)}
            </button>
            <p className="muted small">{t.focus.examStartHint}</p>
          </div>
        )}
        {sitting && <p className="notice">{t.focus.examLocked}</p>}
        {resumed && !sitting && (
          <p className="notice resumed">
            {t.exam.resumed}{" "}
            <button className="link-button" onClick={startFresh}>
              {t.exam.startFresh}
            </button>
          </p>
        )}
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

              {!sitting && (
                <button className="button-quiet" onClick={() => toggleRevealed(qi)} aria-expanded={revealed[qi]}>
                  {revealed[qi] ? t.exam.hideScheme : t.exam.markMyAnswer}
                </button>
              )}

              {revealed[qi] && !sitting && (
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

      {markedAny && !sitting && (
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

function Timer({ minutes, endsAt, onEndsAt }: { minutes: number; endsAt: number | null; onEndsAt: (endsAt: number | null) => void }) {
  const { t } = useLanguage();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [endsAt]);

  if (endsAt === null) {
    return (
      <button className="button" onClick={() => { setNow(Date.now()); onEndsAt(Date.now() + minutes * 60_000); }}>
        {t.exam.startTimer(minutes)}
      </button>
    );
  }

  const left = Math.max(0, Math.round((endsAt - now) / 1000));
  const label = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <div className={`timer ${left === 0 ? "timer-done" : ""}`} role="timer" aria-live={left === 0 ? "assertive" : "off"}>
      {left === 0 ? t.exam.timeUp : t.exam.timeLeft(label)}
      <button className="button-quiet" onClick={() => onEndsAt(null)}>
        {t.exam.stop}
      </button>
    </div>
  );
}
