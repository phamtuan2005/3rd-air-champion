// Only the type, so importing a practice set does not pull zod (and with it
// the whole study schema) into the page's bundle.
import type { Difficulty } from "../study.js";
import type { SubjectId } from "../subjects.js";

export interface PracticeProblem {
  /**
   * Stable within the subject: it is the link anchor and the key the German
   * set is written against, so it must not be renamed once published.
   */
  id: string;
  /**
   * How far a student has to reach. "foundation" says plainly what to do and
   * needs one formula; "standard" is exam level; "advanced" needs more than
   * one idea put together, and usually a step that is not asked for directly.
   */
  difficulty: Difficulty;
  /** The question. Markdown with LaTeX: $...$ inline, $$...$$ on its own line. */
  problem: string;
  /** The nudge that gets a stuck student moving, without giving the answer away. */
  hint: string;
  /** The result on its own, for a student who only wants to check. Markdown. */
  answer: string;
  /** The way there, step by step. Markdown, usually a numbered list. */
  solution: string;
}

export interface PracticeTopic {
  /**
   * The same id as the formula-sheet topic, so a problem set and the formulas
   * it practises share an anchor and can link to each other.
   */
  id: string;
  problems: PracticeProblem[];
}

export type PracticeSets = Record<SubjectId, PracticeTopic[]>;

/**
 * A problem in another language. Everything is retranslated rather than
 * patched, because a worked solution is prose: there is no part of it that
 * survives translation unchanged the way a formula's LaTeX does.
 *
 * German numbers are written out by hand here (decimal comma, "12,5"), not run
 * through germanNumbers() like the formula sheet: that works on bare LaTeX, and
 * would also rewrite full stops in the surrounding sentences.
 */
export interface ProblemTranslation {
  problem: string;
  hint: string;
  answer: string;
  solution: string;
}

/** Keyed by problem id, not by the English text, which is far too long to key on. */
export type TopicPracticeTranslation = Record<string, ProblemTranslation>;

/** Keyed by topic id. */
export type PracticeTranslation = Record<string, TopicPracticeTranslation>;
