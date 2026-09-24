import { scoreQuiz, type Quiz } from "@tilearn/shared";
import { useEffect, useMemo, useState } from "react";
import { forgetAttempt, loadQuizAttempt, saveAttempt } from "../attempts";
import { Rich } from "../components/Rich";
import { useLanguage } from "../i18n";

const LETTERS = "ABCDEFGH";

export function QuizView({ quiz, attemptId }: { quiz: Quiz; attemptId: string }) {
  const { t } = useLanguage();
  // Read once, on mount. After that the state below is the truth, and re-reading
  // storage would fight the student's own clicks.
  const saved = useMemo(() => loadQuizAttempt(attemptId, quiz), [attemptId, quiz]);
  const [answers, setAnswers] = useState<(number | null)[]>(() => saved?.answers ?? quiz.questions.map(() => null));
  const [checked, setChecked] = useState(() => saved?.checked ?? false);
  // Only so it can be said once, and only while the restored answers are untouched.
  const [resumed, setResumed] = useState(() => saved !== null);
  const answered = answers.filter((a) => a !== null).length;
  const score = scoreQuiz(quiz, answers);

  // An untouched quiz saves nothing, so merely opening one does not use up a
  // slot in the store — and starting again clears the attempt by the same
  // route, rather than needing a call of its own.
  useEffect(() => {
    if (checked || answers.some((a) => a !== null)) saveAttempt(attemptId, { answers, checked });
    else forgetAttempt(attemptId);
  }, [attemptId, answers, checked]);

  function pick(question: number, option: number) {
    if (checked) return;
    setResumed(false);
    setAnswers((current) => current.map((a, i) => (i === question ? option : a)));
  }

  function restart() {
    setAnswers(quiz.questions.map(() => null));
    setChecked(false);
    setResumed(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (quiz.questions.length === 0) {
    return <p className="notice">{t.quiz.empty}</p>;
  }

  return (
    <article className="study">
      <h2>{quiz.title}</h2>
      {resumed && !checked && (
        <p className="notice resumed">
          {t.quiz.resumed}{" "}
          <button className="link-button" onClick={restart}>
            {t.quiz.startFresh}
          </button>
        </p>
      )}
      {checked && <ScoreBanner correct={score.correct} total={score.total} onRestart={restart} />}

      <ol className="questions">
        {quiz.questions.map((q, qi) => (
          <li key={qi} className="card question">
            <div className="question-head">
              <span className="question-number">{t.quiz.question(qi + 1)}</span>
              <span className="pill">{q.topic}</span>
            </div>
            <Rich>{q.question}</Rich>
            <div className="options-list" role="radiogroup" aria-label={t.quiz.optionsFor(qi + 1)}>
              {q.options.map((option, oi) => {
                const chosen = answers[qi] === oi;
                const state = !checked ? (chosen ? "chosen" : "") : oi === q.correct_option ? "correct" : chosen ? "wrong" : "faded";
                return (
                  <button
                    key={oi}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    className={`option ${state}`}
                    onClick={() => pick(qi, oi)}
                    disabled={checked}
                  >
                    <span className="option-letter">{LETTERS[oi]}</span>
                    <Rich inline>{option}</Rich>
                  </button>
                );
              })}
            </div>
            {checked && (
              <div className={`explanation ${answers[qi] === q.correct_option ? "is-correct" : "is-wrong"}`}>
                <strong>
                  {answers[qi] === q.correct_option
                    ? t.quiz.right
                    : answers[qi] === null
                      ? t.quiz.skipped(LETTERS[q.correct_option])
                      : t.quiz.answerIs(LETTERS[q.correct_option])}
                </strong>{" "}
                <Rich>{q.explanation}</Rich>
              </div>
            )}
          </li>
        ))}
      </ol>

      {checked ? (
        <ScoreBanner correct={score.correct} total={score.total} onRestart={restart} />
      ) : (
        <div className="actions sticky-actions">
          <span className="muted small">
            {t.quiz.answered(answered, quiz.questions.length)}
          </span>
          <button className="button" onClick={() => setChecked(true)} disabled={answered === 0}>
            {t.quiz.check}
          </button>
        </div>
      )}
    </article>
  );
}

function ScoreBanner({ correct, total, onRestart }: { correct: number; total: number; onRestart: () => void }) {
  const { t } = useLanguage();
  const percent = Math.round((correct / total) * 100);
  const message = percent === 100 ? t.quiz.allRight : percent >= 70 ? t.quiz.solid : t.quiz.readAndRetry;
  return (
    <div className="card score">
      <span className="score-number">
        {correct}/{total}
      </span>
      <span>{message}</span>
      <button className="button-quiet" onClick={onRestart}>
        {t.quiz.tryAgain}
      </button>
    </div>
  );
}
