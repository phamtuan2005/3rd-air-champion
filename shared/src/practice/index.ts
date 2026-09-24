import { formulaSheet } from "../formulas/index.js";
import type { Language } from "../language.js";
import type { SubjectId } from "../subjects.js";
import { CHEMISTRY_PRACTICE } from "./chemistry.js";
import { CHEMISTRY_PRACTICE_DE } from "./de/chemistry.js";
import { ENGINEERING_PRACTICE_DE } from "./de/engineering.js";
import { MATHS_PRACTICE_DE } from "./de/maths.js";
import { PHYSICS_PRACTICE_DE } from "./de/physics.js";
import { ENGINEERING_PRACTICE } from "./engineering.js";
import { MATHS_PRACTICE } from "./maths.js";
import { PHYSICS_PRACTICE } from "./physics.js";
import type { PracticeProblem, PracticeSets, PracticeTranslation } from "./types.js";

export * from "./types.js";

/**
 * Hand-written practice problems, one set per formula-sheet topic. Imported
 * through "@tilearn/shared/practice" rather than the main index, so the client
 * loads them only on the practice page.
 *
 * Every formula-sheet topic has a set except the two "constants" tables, which
 * are for looking things up, not for practising, and the eight engineering
 * topics nobody has written problems for yet. A subject added later can
 * start with an empty list: everything that reads this copes with one rather
 * than assuming every subject has problems.
 */
export const PRACTICE_SETS: PracticeSets = {
  maths: MATHS_PRACTICE,
  physics: PHYSICS_PRACTICE,
  chemistry: CHEMISTRY_PRACTICE,
  // Engineering has three of its eleven topics so far, the ones a chemical
  // engineer's first year is actually spent in. The other eight sheet topics
  // have no set, which practiceSet() handles by skipping them: the page shows
  // the three that exist rather than listing eight empty ones.
  engineering: ENGINEERING_PRACTICE,
};

export const GERMAN_PRACTICE: Record<SubjectId, PracticeTranslation> = {
  maths: MATHS_PRACTICE_DE,
  physics: PHYSICS_PRACTICE_DE,
  chemistry: CHEMISTRY_PRACTICE_DE,
  engineering: ENGINEERING_PRACTICE_DE,
};

/** A topic's problems, with the name and description the formula sheet gives it. */
export interface PracticeTopicView {
  id: string;
  name: string;
  description: string;
  problems: PracticeProblem[];
}

export function problemCount(subject: SubjectId): number {
  return PRACTICE_SETS[subject].reduce((sum, topic) => sum + topic.problems.length, 0);
}

/**
 * The problem sets in the student's language.
 *
 * Topic names and descriptions are taken from the formula sheet rather than
 * written again here: the two are the same topics, they already exist in both
 * languages, and a second copy would drift. Walking the sheet in its own order
 * also keeps practice in the order a student meets the topics on the sheet.
 */
export function practiceSet(subject: SubjectId, language: Language): PracticeTopicView[] {
  const sets = PRACTICE_SETS[subject];
  if (sets.length === 0) return [];
  const translation = GERMAN_PRACTICE[subject];
  const byId = new Map(sets.map((topic) => [topic.id, topic]));

  const views: PracticeTopicView[] = [];
  for (const sheetTopic of formulaSheet(subject, language)) {
    const set = byId.get(sheetTopic.id);
    if (!set) continue;
    views.push({
      id: sheetTopic.id,
      name: sheetTopic.name,
      description: sheetTopic.description,
      problems: set.problems.map((problem) => {
        if (language === "en") return problem;
        const de = translation[set.id]?.[problem.id];
        // A missing translation shows the English rather than an empty card;
        // practice.test.ts fails long before a student could see that.
        if (!de) return problem;
        return { id: problem.id, difficulty: problem.difficulty, ...de };
      }),
    });
  }
  return views;
}
