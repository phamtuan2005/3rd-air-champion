import type { SubjectId } from "../subjects.js";

export interface Formula {
  name: string;
  /**
   * LaTeX without surrounding $ signs. Chemistry may use mhchem (\ce{...}).
   * Separate equations go side by side with \qquad: the page puts each on its
   * own line, so they fit a card. A \quad keeps things on the same line.
   */
  latex: string;
  /** What the symbols stand for, with units. Markdown with $...$ maths. */
  symbols?: string;
  /** When it applies, or the mistake students make with it. Markdown. */
  note?: string;
}

export interface FormulaTopic {
  /** Used as the page anchor, so it must stay stable once published. */
  id: string;
  name: string;
  description: string;
  formulas: Formula[];
}

export type FormulaSheets = Record<SubjectId, FormulaTopic[]>;

/**
 * A formula in another language. `latex` is only given where the formula
 * itself changes: words inside \text{...}, or a symbol German schools write
 * differently (U for voltage, D for the spring constant). Decimal commas are
 * added automatically, so numbers need no override.
 */
export interface FormulaTranslation {
  name: string;
  latex?: string;
  symbols?: string;
  note?: string;
}

export interface TopicTranslation {
  name: string;
  description: string;
  /** Keyed by the English formula name. formulas.test.ts checks none is missing. */
  formulas: Record<string, FormulaTranslation>;
}

/** Keyed by topic id. */
export type SheetTranslation = Record<string, TopicTranslation>;
