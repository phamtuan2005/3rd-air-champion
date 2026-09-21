import type { Exam, FormulaExplanation, Quiz } from "./study.js";

// Structured outputs guarantee the shape, not the sense. A quiz question whose
// correct_option points past its options would mark every student wrong, so
// such questions are dropped rather than shown.
export function tidyQuiz(quiz: Quiz): Quiz {
  const questions = quiz.questions.filter(
    (q) =>
      q.options.length >= 2 &&
      Number.isInteger(q.correct_option) &&
      q.correct_option >= 0 &&
      q.correct_option < q.options.length,
  );
  return { ...quiz, questions };
}

// A question's marks should equal what its mark scheme can award. When the two
// disagree, the scheme wins: it is what the student marks themselves against.
export function tidyExam(exam: Exam): Exam {
  const questions = exam.questions
    .map((q) => {
      const mark_scheme = q.mark_scheme.filter((p) => p.marks > 0);
      const schemeMarks = mark_scheme.reduce((sum, p) => sum + p.marks, 0);
      return { ...q, mark_scheme, marks: schemeMarks > 0 ? schemeMarks : q.marks };
    })
    .filter((q) => q.marks > 0);
  return { ...exam, questions };
}

/** answers[i] is the option picked for question i, or null if it was skipped. */
export function scoreQuiz(quiz: Quiz, answers: (number | null)[]) {
  const correct = quiz.questions.filter((q, i) => answers[i] === q.correct_option).length;
  return { correct, total: quiz.questions.length };
}

/** awarded[q][p] is whether the student gave themselves mark-scheme point p of question q. */
export function scoreExam(exam: Exam, awarded: boolean[][]) {
  let scored = 0;
  let total = 0;
  exam.questions.forEach((q, qi) => {
    total += q.marks;
    q.mark_scheme.forEach((p, pi) => {
      if (awarded[qi]?.[pi]) scored += p.marks;
    });
  });
  return { scored, total };
}

// Same idea for a formula explanation. An empty symbol row or a blank bullet
// renders as a stray dot next to nothing, which reads like the page is broken
// rather than like a short explanation.
export function tidyFormulaExplanation(explanation: FormulaExplanation): FormulaExplanation {
  const kept = (lines: string[]) => lines.filter((line) => line.trim() !== "");
  return {
    ...explanation,
    symbols: explanation.symbols.filter((s) => s.symbol.trim() !== "" && s.meaning.trim() !== ""),
    derivation: {
      ...explanation.derivation,
      steps: explanation.derivation.steps.filter((step) => step.maths.trim() !== "" || step.why.trim() !== ""),
    },
    conditions: kept(explanation.conditions),
    in_context: kept(explanation.in_context),
    pitfalls: kept(explanation.pitfalls),
  };
}
