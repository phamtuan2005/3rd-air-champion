import katex from "katex";
import "katex/contrib/mhchem";
import { DIFFICULTIES, LANGUAGES, SUBJECT_IDS } from "@tilearn/shared";
import { FORMULA_SHEETS } from "@tilearn/shared/formulas";
import { GERMAN_PRACTICE, PRACTICE_SETS, practiceSet, problemCount } from "@tilearn/shared/practice";
import { describe, expect, it } from "vitest";
import { PRACTICE_PROBLEM_COUNTS, PRACTICE_TOPIC_COUNTS } from "./labels";

// Same reasoning as formulas.test.ts: the problems are hand-typed LaTeX, and
// KaTeX does not fail loudly in the page — an unknown command just shows up as
// red text a student may not notice. So everything is rendered here with errors
// switched on, in both languages.
function render(latex: string) {
  return katex.renderToString(latex, { throwOnError: true, strict: "ignore", displayMode: false });
}

const inlineMaths = (markdown: string) => [...markdown.matchAll(/\$([^$]+)\$/g)].map((m) => m[1]);

/** Every piece of text a student reads on a problem. */
const partsOf = (p: { problem: string; hint: string; answer: string; solution: string }) => ({
  problem: p.problem,
  hint: p.hint,
  answer: p.answer,
  solution: p.solution,
});

/**
 * The numbers in a piece of text, as plain JavaScript numbers.
 *
 * German writes 9,81 where English writes 9.81 — inside maths as 9{,}81, and
 * in the surrounding sentence as a plain comma — and both languages separate
 * thousands with a LaTeX thin space. All three are normalised away so the two
 * versions of an answer can be compared digit for digit.
 */
function numbersIn(text: string): number[] {
  const plain = text
    .replace(/\\,/g, "")
    .replace(/\{,\}/g, ".")
    .replace(/(\d),(\d)/g, "$1.$2");
  return [...plain.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0])).sort((a, b) => a - b);
}

describe("practice sets", () => {
  it("counts the topics and problems the subject page promises", () => {
    for (const subject of SUBJECT_IDS) {
      expect(PRACTICE_SETS[subject].length, `${subject} topics`).toBe(PRACTICE_TOPIC_COUNTS[subject]);
      expect(problemCount(subject), `${subject} problems`).toBe(PRACTICE_PROBLEM_COUNTS[subject]);
    }
  });

  it("only uses topic ids the formula sheet has, so every anchor and name resolves", () => {
    for (const subject of SUBJECT_IDS) {
      const sheetIds = new Set(FORMULA_SHEETS[subject].map((t) => t.id));
      for (const topic of PRACTICE_SETS[subject]) {
        expect(sheetIds.has(topic.id), `${subject}/${topic.id} is not a formula-sheet topic`).toBe(true);
      }
    }
  });
});

// Only subjects that have problems. A new subject can start with an empty set
// without this test failing for it.
const WITH_PRACTICE = SUBJECT_IDS.filter((s) => PRACTICE_SETS[s].length > 0);

describe.each(WITH_PRACTICE)("%s practice", (subject) => {
  const topics = PRACTICE_SETS[subject];

  it("gives every problem its own id, and ids stay in the anchor shape", () => {
    const ids = topics.flatMap((t) => t.problems.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z-]+-\d+$/);
  });

  // The point of the feature: a student should be able to warm up and then be
  // stretched, in every topic, not just in the ones that were easy to write.
  it("offers every level in every topic", () => {
    for (const topic of topics) {
      const levels = new Set(topic.problems.map((p) => p.difficulty));
      for (const level of DIFFICULTIES) {
        expect(levels.has(level), `${topic.id} has nothing at "${level}"`).toBe(true);
      }
    }
  });

  it("orders each topic from the easiest level to the hardest", () => {
    for (const topic of topics) {
      const ranks = topic.problems.map((p) => DIFFICULTIES.indexOf(p.difficulty));
      expect([...ranks].sort((a, b) => a - b), topic.id).toEqual(ranks);
    }
  });

  it.each(LANGUAGES)("renders every piece of maths a student reads (%s)", (language) => {
    for (const topic of practiceSet(subject, language)) {
      for (const problem of topic.problems) {
        for (const [part, text] of Object.entries(partsOf(problem))) {
          const where = `${language} ${topic.id} / ${problem.id} / ${part}`;
          expect(text.trim(), where).not.toBe("");
          // An unmatched $ would swallow the rest of the text as maths.
          expect((text.match(/\$/g) ?? []).length % 2, `${where}: odd number of $`).toBe(0);
          for (const maths of inlineMaths(text)) {
            expect(() => render(maths), `${where}: $${maths}$`).not.toThrow();
          }
        }
      }
    }
  });

  it("translates every problem into German, and nothing that no longer exists", () => {
    const german = GERMAN_PRACTICE[subject];
    expect(Object.keys(german).sort()).toEqual(topics.map((t) => t.id).sort());
    for (const topic of topics) {
      const translated = german[topic.id];
      expect(Object.keys(translated).sort(), topic.id).toEqual(topic.problems.map((p) => p.id).sort());
    }
  });

  it("actually shows the German, not the English, in German", () => {
    const en = practiceSet(subject, "en");
    const de = practiceSet(subject, "de");
    for (const [i, topic] of de.entries()) {
      for (const [j, problem] of topic.problems.entries()) {
        expect(problem.problem, problem.id).not.toBe(en[i].problems[j].problem);
      }
    }
  });

  /**
   * The one that matters most. A translation that quietly changes a value
   * would leave a German student revising from a different answer to the
   * English one, and nothing else here would notice.
   */
  it("gives the same numerical answer in both languages", () => {
    const german = GERMAN_PRACTICE[subject];
    for (const topic of topics) {
      for (const problem of topic.problems) {
        const de = german[topic.id][problem.id];
        expect(numbersIn(de.answer), `${problem.id}: German answer "${de.answer}"`).toEqual(numbersIn(problem.answer));
      }
    }
  });
});
