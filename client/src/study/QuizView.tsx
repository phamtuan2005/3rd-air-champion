import { scoreQuiz, type Quiz } from "@tilearn/shared";
import { useState } from "react";
import { Rich } from "../components/Rich";

const LETTERS = "ABCDEFGH";

export function QuizView({ quiz }: { quiz: Quiz }) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => quiz.questions.map(() => null));
  const [checked, setChecked] = useState(false);
  const answered = answers.filter((a) => a !== null).length;
  const score = scoreQuiz(quiz, answers);

  function pick(question: number, option: number) {
    if (checked) return;
    setAnswers((current) => current.map((a, i) => (i === question ? option : a)));
  }

  function restart() {
    setAnswers(quiz.questions.map(() => null));
    setChecked(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (quiz.questions.length === 0) {
    return <p className="notice">This quiz came back without usable questions. Make a new one.</p>;
  }

  return (
    <article className="study">
      <h2>{quiz.title}</h2>
      {checked && <ScoreBanner correct={score.correct} total={score.total} onRestart={restart} />}

      <ol className="questions">
        {quiz.questions.map((q, qi) => (
          <li key={qi} className="card question">
            <div className="question-head">
              <span className="question-number">Question {qi + 1}</span>
              <span className="pill">{q.topic}</span>
            </div>
            <Rich>{q.question}</Rich>
            <div className="options-list" role="radiogroup" aria-label={`Question ${qi + 1} options`}>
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
                    ? "Right."
                    : answers[qi] === null
                      ? `Skipped. The answer is ${LETTERS[q.correct_option]}.`
                      : `The answer is ${LETTERS[q.correct_option]}.`}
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
            {answered} of {quiz.questions.length} answered
          </span>
          <button className="button" onClick={() => setChecked(true)} disabled={answered === 0}>
            Check my answers
          </button>
        </div>
      )}
    </article>
  );
}

function ScoreBanner({ correct, total, onRestart }: { correct: number; total: number; onRestart: () => void }) {
  const percent = Math.round((correct / total) * 100);
  const message =
    percent === 100 ? "Every one right." : percent >= 70 ? "Solid. Read the explanations for the ones you missed." : "Read the explanations below, then try again.";
  return (
    <div className="card score">
      <span className="score-number">
        {correct}/{total}
      </span>
      <span>{message}</span>
      <button className="button-quiet" onClick={onRestart}>
        Try again
      </button>
    </div>
  );
}
