import { describe, expect, it } from "vitest";
import { scoreExam, scoreQuiz, tidyExam, tidyFormulaExplanation, tidyQuiz } from "./checks.js";
import type { Exam, FormulaExplanation, Quiz } from "./study.js";

const question = (correct_option: number, options = ["a", "b", "c", "d"]) => ({
  question: "?",
  options,
  correct_option,
  explanation: "",
  topic: "t",
});

describe("tidyQuiz", () => {
  it("keeps questions whose answer is one of the options", () => {
    const quiz: Quiz = { title: "q", questions: [question(0), question(3)] };
    expect(tidyQuiz(quiz).questions).toHaveLength(2);
  });

  it("drops questions whose answer points past the options, which would mark everyone wrong", () => {
    const quiz: Quiz = {
      title: "q",
      questions: [question(4), question(-1), question(1.5), question(0, ["only one"])],
    };
    expect(tidyQuiz(quiz).questions).toHaveLength(0);
  });
});

describe("tidyExam", () => {
  const examQuestion = (marks: number, scheme: number[]) => ({
    prompt: "",
    marks,
    topic: "",
    worked_solution: "",
    mark_scheme: scheme.map((m) => ({ point: "", marks: m })),
  });

  it("makes a question worth what its mark scheme can award", () => {
    const exam: Exam = {
      title: "",
      duration_minutes: 60,
      instructions: "",
      questions: [examQuestion(5, [2, 2])],
    };
    expect(tidyExam(exam).questions[0].marks).toBe(4);
  });

  it("keeps the stated marks when the scheme awards nothing, and drops questions worth nothing", () => {
    const exam: Exam = {
      title: "",
      duration_minutes: 60,
      instructions: "",
      questions: [examQuestion(3, []), examQuestion(0, [])],
    };
    const tidy = tidyExam(exam);
    expect(tidy.questions).toHaveLength(1);
    expect(tidy.questions[0].marks).toBe(3);
  });

  it("times the exam for as long as the student asked, and keeps any other stated time sane", () => {
    const exam = (duration_minutes: number): Exam => ({ title: "", duration_minutes, instructions: "", questions: [examQuestion(2, [2])] });
    expect(tidyExam(exam(45), 90).duration_minutes).toBe(90);
    expect(tidyExam(exam(0)).duration_minutes).toBe(60);
    expect(tidyExam(exam(Number.NaN)).duration_minutes).toBe(60);
    expect(tidyExam(exam(6000)).duration_minutes).toBe(240);
    expect(tidyExam(exam(2)).duration_minutes).toBe(10);
    expect(tidyExam(exam(44.6)).duration_minutes).toBe(45);
  });
});

describe("scoring", () => {
  it("counts only answered questions that match", () => {
    const quiz: Quiz = { title: "q", questions: [question(0), question(1), question(2)] };
    expect(scoreQuiz(quiz, [0, 2, null])).toEqual({ correct: 1, total: 3 });
  });

  it("adds up the mark-scheme points a student gave themselves", () => {
    const exam: Exam = tidyExam({
      title: "",
      duration_minutes: 30,
      instructions: "",
      questions: [
        { prompt: "", marks: 3, topic: "", worked_solution: "", mark_scheme: [{ point: "", marks: 1 }, { point: "", marks: 2 }] },
        { prompt: "", marks: 4, topic: "", worked_solution: "", mark_scheme: [{ point: "", marks: 4 }] },
      ],
    });
    expect(scoreExam(exam, [[true, false], []])).toEqual({ scored: 1, total: 7 });
  });
});

describe("tidyFormulaExplanation", () => {
  const explanation: FormulaExplanation = {
    in_short: "Force is mass times acceleration.",
    symbols: [
      { symbol: "F", name: "force", unit: "N", meaning: "The resultant force." },
      { symbol: "", name: "", unit: "", meaning: "" },
      { symbol: "m", name: "mass", unit: "kg", meaning: "   " },
    ],
    derivation: { start: "From momentum.", steps: [{ maths: "F = ma", why: "" }, { maths: "", why: "" }] },
    conditions: ["Constant mass.", "  "],
    in_context: [""],
    pitfalls: ["Using one force, not the resultant."],
  };

  // Structured outputs guarantee the shape, not that every slot was worth
  // filling. A blank bullet renders as a dot next to nothing, which reads as a
  // broken page rather than as a short explanation.
  it("drops symbols and bullets that say nothing, and keeps the rest", () => {
    const tidy = tidyFormulaExplanation(explanation);
    expect(tidy.symbols.map((s) => s.symbol)).toEqual(["F"]);
    expect(tidy.derivation.steps).toEqual([{ maths: "F = ma", why: "" }]);
    expect(tidy.conditions).toEqual(["Constant mass."]);
    expect(tidy.in_context).toEqual([]);
    expect(tidy.pitfalls).toHaveLength(1);
    expect(tidy.in_short).toBe(explanation.in_short);
  });
});
