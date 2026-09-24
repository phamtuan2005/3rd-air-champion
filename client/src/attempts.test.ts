import type { Exam, Quiz } from "@tilearn/shared";
import { describe, expect, it } from "vitest";
import { attemptKey, fitsExam, fitsQuiz, prune } from "./attempts";

const quiz: Quiz = {
  title: "Newton's laws",
  questions: [
    { topic: "First law", question: "q1", options: ["a", "b", "c", "d"], correct_option: 0, explanation: "e" },
    { topic: "Second law", question: "q2", options: ["a", "b"], correct_option: 1, explanation: "e" },
  ],
};

const exam: Exam = {
  title: "Paper 1",
  duration_minutes: 45,
  instructions: "Answer everything.",
  questions: [
    { topic: "Statics", prompt: "p1", marks: 3, mark_scheme: [{ point: "x", marks: 2 }, { point: "y", marks: 1 }], worked_solution: "s" },
    { topic: "Fluids", prompt: "p2", marks: 1, mark_scheme: [{ point: "z", marks: 1 }], worked_solution: "s" },
  ],
};

describe("attemptKey", () => {
  // The whole point of including the time: pressing "Make a new one" must not
  // drop last week's answers onto this week's questions.
  it("changes when the quiz is generated again", () => {
    const before = attemptKey("m1", "quiz", "2026-09-12T10:00:00.000Z");
    const after = attemptKey("m1", "quiz", "2026-09-19T10:00:00.000Z");
    expect(after).not.toBe(before);
  });

  it("keeps the two tabs of one material apart", () => {
    expect(attemptKey("m1", "quiz", "t")).not.toBe(attemptKey("m1", "exam", "t"));
  });
});

describe("fitsQuiz", () => {
  it("gives back an attempt that matches the quiz on screen", () => {
    const attempt = { answers: [2, null], checked: true };
    expect(fitsQuiz(attempt, quiz)).toEqual(attempt);
  });

  it("turns down an attempt with the wrong number of questions", () => {
    expect(fitsQuiz({ answers: [0], checked: false }, quiz)).toBeNull();
  });

  /**
   * An option index that is not there would render as nothing chosen and score
   * as wrong, which a student would read as TiLearn having lost their answer.
   */
  it("turns down an answer pointing at an option that does not exist", () => {
    expect(fitsQuiz({ answers: [0, 5], checked: false }, quiz)).toBeNull();
  });

  it("copes with nothing saved, or with something that is not an attempt", () => {
    expect(fitsQuiz(undefined, quiz)).toBeNull();
    expect(fitsQuiz(null, quiz)).toBeNull();
    expect(fitsQuiz("answers", quiz)).toBeNull();
    expect(fitsQuiz({ answers: [0, 1] }, quiz)).toBeNull();
  });
});

describe("fitsExam", () => {
  it("gives back ticks and a clock that match the paper on screen", () => {
    const attempt = { revealed: [true, false], awarded: [[true, false], [false]], endsAt: 1_700_000_000_000 };
    expect(fitsExam(attempt, exam)).toEqual(attempt);
  });

  it("accepts a paper whose timer is not running", () => {
    const attempt = { revealed: [false, false], awarded: [[false, false], [false]], endsAt: null };
    expect(fitsExam(attempt, exam)).toEqual(attempt);
  });

  // A mark scheme with a different number of points means the marks would land
  // against the wrong lines, and the total would be quietly wrong.
  it("turns down ticks that do not line up with the mark scheme", () => {
    expect(fitsExam({ revealed: [true, false], awarded: [[true], [false]], endsAt: null }, exam)).toBeNull();
  });

  it("turns down an attempt from a paper with a different number of questions", () => {
    expect(fitsExam({ revealed: [true], awarded: [[true, false]], endsAt: null }, exam)).toBeNull();
  });
});

describe("prune", () => {
  const store = (count: number) =>
    Object.fromEntries(Array.from({ length: count }, (_, i) => [`k${i}`, { at: i, attempt: {} }]));

  it("leaves a store under the cap alone", () => {
    const small = store(3);
    expect(prune(small, 5)).toBe(small);
  });

  it("keeps the most recently written and drops the rest", () => {
    expect(Object.keys(prune(store(5), 2)).sort()).toEqual(["k3", "k4"]);
  });

  // Written by an older version, before entries carried a time.
  it("does not throw on an entry with no timestamp", () => {
    const mixed = { old: { attempt: {} } as never, new: { at: 5, attempt: {} } };
    expect(Object.keys(prune(mixed, 1))).toEqual(["new"]);
  });
});
