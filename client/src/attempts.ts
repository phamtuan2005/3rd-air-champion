import type { Exam, Quiz, StudyKind } from "@tilearn/shared";

/**
 * What a student had filled in last time they were on a quiz or a mock exam.
 *
 * Kept in this browser, like the language choice and the material opened last:
 * there are no accounts yet, so there is nowhere else it could belong to one
 * student.
 *
 * It matters more here than it sounds. Generating a quiz is a paid request, so
 * the saved quiz is the thing worth coming back to — and before this, a refresh
 * or a tap on another tab threw the answers away and the only visible way back
 * was "Make a new one", which charges for a fresh one. Remembering the attempt
 * costs nothing and makes the one that was already paid for worth reopening.
 */
const STORAGE_KEY = "tilearn.attempts";

/**
 * Attempts are small, but nothing ever deletes one, so without a cap a term of
 * revision would fill the browser's quota and then every write would throw.
 * The least recently touched go first.
 */
const KEEP = 20;

export interface QuizAttempt {
  answers: (number | null)[];
  /** True once the student has pressed Check: the score and explanations are showing. */
  checked: boolean;
}

export interface ExamAttempt {
  revealed: boolean[];
  awarded: boolean[][];
  /** When the timer runs out, as epoch milliseconds, or null if it is not running. */
  endsAt: number | null;
}

interface Entry {
  /** Last written, so the cap above can drop the stalest. */
  at: number;
  attempt: unknown;
}

type Store = Record<string, Entry>;

/**
 * The generation time is part of the key, not just the material and the tab.
 *
 * A student who presses "Make a new one" gets different questions under the
 * same material and kind, and last week's answers must not be laid over them.
 * StudyView keys the component on generatedAt for exactly the same reason.
 */
export function attemptKey(materialId: string, kind: StudyKind, generatedAt: string): string {
  return `${materialId}:${kind}:${generatedAt}`;
}

function readStore(): Store {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (value && typeof value === "object" && !Array.isArray(value)) return value as Store;
  } catch {
    // Blocked storage, or something else wrote nonsense under the key: start
    // again rather than losing the page over it.
  }
  return {};
}

function writeStore(store: Store): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prune(store)));
  } catch {
    // Private windows and full quotas both land here. Nothing is saved, and the
    // quiz carries on working exactly as it did before attempts existed.
  }
}

/** Drops the least recently written entries once there are more than `keep`. */
export function prune(store: Store, keep = KEEP): Store {
  const keys = Object.keys(store);
  if (keys.length <= keep) return store;
  const freshest = keys.sort((a, b) => (store[b].at ?? 0) - (store[a].at ?? 0)).slice(0, keep);
  return Object.fromEntries(freshest.map((key) => [key, store[key]]));
}

export function saveAttempt(key: string, attempt: QuizAttempt | ExamAttempt): void {
  const store = readStore();
  store[key] = { at: Date.now(), attempt };
  writeStore(store);
}

export function forgetAttempt(key: string): void {
  const store = readStore();
  if (!(key in store)) return;
  delete store[key];
  writeStore(store);
}

/**
 * A saved quiz attempt, but only if it still fits the quiz on screen.
 *
 * The key already rules out a regenerated quiz, so this is really a guard
 * against a hand-edited or half-written value: an answer pointing at an option
 * that is not there would render as nothing chosen and score as wrong, which
 * would look like TiLearn losing the student's answer.
 */
export function fitsQuiz(value: unknown, quiz: Quiz): QuizAttempt | null {
  if (!value || typeof value !== "object") return null;
  const { answers, checked } = value as Partial<QuizAttempt>;
  if (!Array.isArray(answers) || answers.length !== quiz.questions.length) return null;
  if (typeof checked !== "boolean") return null;
  const fits = answers.every(
    (answer, qi) => answer === null || (Number.isInteger(answer) && answer >= 0 && answer < quiz.questions[qi].options.length),
  );
  return fits ? { answers, checked } : null;
}

/** The same for a mock exam: the ticks have to line up with the mark scheme. */
export function fitsExam(value: unknown, exam: Exam): ExamAttempt | null {
  if (!value || typeof value !== "object") return null;
  const { revealed, awarded, endsAt } = value as Partial<ExamAttempt>;
  if (!Array.isArray(revealed) || revealed.length !== exam.questions.length) return null;
  if (!Array.isArray(awarded) || awarded.length !== exam.questions.length) return null;
  if (!revealed.every((r) => typeof r === "boolean")) return null;
  const ticksFit = awarded.every(
    (points, qi) =>
      Array.isArray(points) && points.length === exam.questions[qi].mark_scheme.length && points.every((p) => typeof p === "boolean"),
  );
  if (!ticksFit) return null;
  if (endsAt !== null && typeof endsAt !== "number") return null;
  return { revealed, awarded, endsAt };
}

export function loadQuizAttempt(key: string, quiz: Quiz): QuizAttempt | null {
  return fitsQuiz(readStore()[key]?.attempt, quiz);
}

export function loadExamAttempt(key: string, exam: Exam): ExamAttempt | null {
  return fitsExam(readStore()[key]?.attempt, exam);
}
