import type { Language } from "../language.js";
import type { SubjectId } from "../subjects.js";
import { CHEMISTRY_FORMULAS } from "./chemistry.js";
import { CHEMISTRY_DE } from "./de/chemistry.js";
import { MATHS_DE } from "./de/maths.js";
import { PHYSICS_DE } from "./de/physics.js";
import { MATHS_FORMULAS } from "./maths.js";
import { PHYSICS_FORMULAS } from "./physics.js";
import type { FormulaSheets, FormulaTopic, SheetTranslation } from "./types.js";

export * from "./types.js";

// Hand-written, not generated: a formula sheet has to be right every time and
// costs nothing to open. It is imported through "@tilearn/shared/formulas"
// rather than the main index, so the client loads it only on the formula page.
export const FORMULA_SHEETS: FormulaSheets = {
  maths: MATHS_FORMULAS,
  physics: PHYSICS_FORMULAS,
  chemistry: CHEMISTRY_FORMULAS,
};

export const GERMAN_SHEETS: Record<SubjectId, SheetTranslation> = {
  maths: MATHS_DE,
  physics: PHYSICS_DE,
  chemistry: CHEMISTRY_DE,
};

/**
 * German schools write a decimal comma and a centred dot for multiplication:
 * 9,81 and 6,022 · 10²³. In LaTeX a bare comma adds a space after it, so it is
 * written {,}. Done here rather than by hand so no number on the German sheet
 * is missed, and so the English and German values cannot drift apart.
 */
export function germanNumbers(latex: string): string {
  return latex.replace(/(\d)\.(\d)/g, "$1{,}$2").replace(/\\times\s*10\b/g, "\\cdot 10");
}

/** The sheet in the student's language. Topic ids stay the same, so links work in both. */
export function formulaSheet(subject: SubjectId, language: Language): FormulaTopic[] {
  const topics = FORMULA_SHEETS[subject];
  if (language === "en") return topics;
  const translation = GERMAN_SHEETS[subject];
  return topics.map((topic) => {
    const t = translation[topic.id];
    // A missing translation shows the English rather than an empty card;
    // formulas.test.ts fails long before a student could see that.
    if (!t) return topic;
    return {
      id: topic.id,
      name: t.name,
      description: t.description,
      formulas: topic.formulas.map((formula) => {
        const f = t.formulas[formula.name];
        if (!f) return formula;
        return {
          name: f.name,
          latex: germanNumbers(f.latex ?? formula.latex),
          symbols: f.symbols,
          note: f.note,
        };
      }),
    };
  });
}
