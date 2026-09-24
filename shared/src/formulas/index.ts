import type { Language } from "../language.js";
import type { SubjectId } from "../subjects.js";
import { CHEMISTRY_FORMULAS } from "./chemistry.js";
import { CHEMISTRY_DE } from "./de/chemistry.js";
import { ENGINEERING_DE } from "./de/engineering.js";
import { MATHS_DE } from "./de/maths.js";
import { PHYSICS_DE } from "./de/physics.js";
import { ENGINEERING_FORMULAS } from "./engineering.js";
import { MATHS_FORMULAS } from "./maths.js";
import { PHYSICS_FORMULAS } from "./physics.js";
import type { Formula, FormulaSheets, FormulaTopic, SheetTranslation } from "./types.js";

export * from "./types.js";

// Hand-written, not generated: a formula sheet has to be right every time and
// costs nothing to open. It is imported through "@tilearn/shared/formulas"
// rather than the main index, so the client loads it only on the formula page.
export const FORMULA_SHEETS: FormulaSheets = {
  maths: MATHS_FORMULAS,
  physics: PHYSICS_FORMULAS,
  chemistry: CHEMISTRY_FORMULAS,
  engineering: ENGINEERING_FORMULAS,
};

export const GERMAN_SHEETS: Record<SubjectId, SheetTranslation> = {
  maths: MATHS_DE,
  physics: PHYSICS_DE,
  chemistry: CHEMISTRY_DE,
  engineering: ENGINEERING_DE,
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

/**
 * One formula off the sheet, worded for the language asked for, looked up by
 * the ENGLISH name it is filed under everywhere (the German sheet is keyed by
 * it too). Returns null for anything not on the sheet, so a request cannot ask
 * for an explanation of a formula nobody has checked by hand.
 */
export function findFormula(
  subject: SubjectId,
  topicId: string,
  englishName: string,
  language: Language,
): { topic: FormulaTopic; formula: Formula } | null {
  const source = FORMULA_SHEETS[subject].find((t) => t.id === topicId);
  if (!source) return null;
  const index = source.formulas.findIndex((f) => f.name === englishName);
  if (index === -1) return null;
  const topic = formulaSheet(subject, language).find((t) => t.id === topicId)!;
  return { topic, formula: topic.formulas[index] };
}

/**
 * The English name each formula is filed under, keyed by the name the sheet
 * shows in this language ("topic id/shown name"). An explanation is saved under
 * the English name in both languages, so a page showing the German sheet needs
 * a way back to it from what the student actually tapped.
 */
export function englishNames(subject: SubjectId, language: Language): Map<string, string> {
  const shown = formulaSheet(subject, language);
  const names = new Map<string, string>();
  FORMULA_SHEETS[subject].forEach((topic, t) => {
    topic.formulas.forEach((formula, f) => {
      names.set(`${topic.id}/${shown[t].formulas[f].name}`, formula.name);
    });
  });
  return names;
}
