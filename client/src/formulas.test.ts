import katex from "katex";
import "katex/contrib/mhchem";
import { LANGUAGES, SUBJECT_IDS } from "@tilearn/shared";
import { FORMULA_SHEETS, GERMAN_SHEETS, englishNames, findFormula, formulaSheet, germanNumbers } from "@tilearn/shared/formulas";
import { describe, expect, it } from "vitest";
import { matchFormulas } from "./formulaSearch";
import { FORMULA_TOPIC_COUNTS } from "./labels";

// The formula sheets are hand-typed LaTeX. KaTeX does not fail loudly in the
// page: an unknown command just shows up as red text a student may not notice.
// So every formula, and every $...$ inside the notes, is rendered here with
// errors switched on, in both languages.
function render(latex: string, displayMode: boolean) {
  return katex.renderToString(latex, { throwOnError: true, strict: "ignore", displayMode });
}

const inlineMaths = (markdown = "") => [...markdown.matchAll(/\$([^$]+)\$/g)].map((m) => m[1]);

describe.each(SUBJECT_IDS)("%s formula sheet", (subject) => {
  const topics = FORMULA_SHEETS[subject];

  it("has topics, each with formulas, and the subject page counts them right", () => {
    expect(topics.length).toBeGreaterThan(5);
    expect(FORMULA_TOPIC_COUNTS[subject]).toBe(topics.length);
    for (const topic of topics) expect(topic.formulas.length, topic.name).toBeGreaterThan(0);
  });

  it("gives every topic its own anchor and every formula its own name within a topic", () => {
    const ids = topics.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const topic of topics) {
      expect(topic.id).toMatch(/^[a-z-]+$/);
      const names = topic.formulas.map((f) => f.name);
      expect(new Set(names).size, topic.name).toBe(names.length);
    }
  });

  it.each(LANGUAGES)("renders every formula and every piece of maths in the notes (%s)", (language) => {
    for (const topic of formulaSheet(subject, language)) {
      for (const formula of topic.formulas) {
        const where = `${language} ${topic.name} / ${formula.name}`;
        expect(() => render(formula.latex, true), where).not.toThrow();
        for (const maths of [...inlineMaths(formula.symbols), ...inlineMaths(formula.note), ...inlineMaths(topic.description)]) {
          expect(() => render(maths, false), `${where}: $${maths}$`).not.toThrow();
        }
        // An unmatched $ would swallow the rest of the note as maths.
        for (const text of [formula.symbols ?? "", formula.note ?? ""]) {
          expect((text.match(/\$/g) ?? []).length % 2, `${where}: odd number of $`).toBe(0);
        }
      }
    }
  });

  // The German sheet is keyed by the English names, so renaming an English
  // formula silently drops its translation. These catch that both ways.
  it("translates every topic and formula into German, and nothing that no longer exists", () => {
    const german = GERMAN_SHEETS[subject];
    expect(Object.keys(german).sort()).toEqual(topics.map((t) => t.id).sort());
    for (const topic of topics) {
      const translated = german[topic.id];
      expect(Object.keys(translated.formulas).sort(), topic.name).toEqual(topic.formulas.map((f) => f.name).sort());
      for (const formula of topic.formulas) {
        const de = translated.formulas[formula.name];
        const where = `${topic.id} / ${formula.name}`;
        expect(de.name.trim(), where).not.toBe("");
        // What the English explains, the German must explain too.
        if (formula.symbols) expect(de.symbols, `${where}: symbols`).toBeTruthy();
        if (formula.note) expect(de.note, `${where}: note`).toBeTruthy();
      }
    }
  });
});

describe("germanNumbers", () => {
  it("writes decimal commas and a centred dot before powers of ten", () => {
    expect(germanNumbers(String.raw`c = 2.998 \times 10^{8}\ \text{m s}^{-1}`)).toBe(String.raw`c = 2{,}998 \cdot 10^{8}\ \text{m s}^{-1}`);
    expect(germanNumbers(String.raw`g = 9.81`)).toBe(String.raw`g = 9{,}81`);
  });

  it("leaves everything else alone, and does not change a number twice", () => {
    for (const latex of [String.raw`a_1 + \ldots`, String.raw`x \times y`, String.raw`\times 100\,\%`, String.raw`9{,}81`]) {
      expect(germanNumbers(latex)).toBe(latex);
    }
  });
});

describe("matchFormulas", () => {
  const sheet = FORMULA_SHEETS.physics;

  it("returns the whole sheet for an empty search", () => {
    expect(matchFormulas(sheet, "  ")).toEqual(sheet);
  });

  it("finds formulas by name, ignoring case and word order", () => {
    const found = matchFormulas(sheet, "LAW snell");
    expect(found.flatMap((t) => t.formulas.map((f) => f.name))).toEqual(["Snell's law"]);
  });

  it("keeps every formula of a topic whose name matches", () => {
    const found = matchFormulas(sheet, "optics");
    expect(found).toHaveLength(1);
    expect(found[0].formulas).toHaveLength(sheet.find((t) => t.id === "optics")!.formulas.length);
  });

  it("narrows to the matching formulas when only a topic's description mentions the word", () => {
    const names = matchFormulas(sheet, "half-life").flatMap((t) => t.formulas.map((f) => f.name));
    expect(names).toEqual(["Half-life"]);
  });

  it("finds a formula through the symbols it uses", () => {
    const names = matchFormulas(sheet, "work function").flatMap((t) => t.formulas.map((f) => f.name));
    expect(names).toContain("Photoelectric effect");
  });

  it("searches the German sheet in German", () => {
    const names = matchFormulas(formulaSheet("physics", "de"), "halbwertszeit").flatMap((t) => t.formulas.map((f) => f.name));
    expect(names).toEqual(["Halbwertszeit"]);
  });
});

// A formula explanation is saved under the English name in both languages. If
// the way back from a shown name to its English one ever broke, a German
// student would pay for a second explanation of a formula already explained.
describe.each(LANGUAGES)("finding a formula from what the sheet shows (%s)", (language) => {
  it("gets from every shown name back to the English one, and to the same formula", () => {
    for (const subject of SUBJECT_IDS) {
      const names = englishNames(subject, language);
      for (const topic of formulaSheet(subject, language)) {
        for (const shown of topic.formulas) {
          const english = names.get(`${topic.id}/${shown.name}`);
          expect(english, `${subject} ${topic.id} / ${shown.name}`).toBeTruthy();
          const found = findFormula(subject, topic.id, english!, language);
          expect(found?.formula.name, `${subject} ${topic.id} / ${shown.name}`).toBe(shown.name);
          expect(found?.topic.id).toBe(topic.id);
        }
      }
    }
  });
});

describe("findFormula", () => {
  it("finds nothing that is not on the sheet, so nothing unchecked gets explained", () => {
    expect(findFormula("physics", "forces", "Made up law", "en")).toBeNull();
    expect(findFormula("physics", "no-such-topic", "Weight", "en")).toBeNull();
    // The German name is not the key: the English one is, in both languages.
    expect(findFormula("physics", "forces", "Gewichtskraft", "de")).toBeNull();
  });

  it("returns the German wording of the formula the English name picks out", () => {
    const found = findFormula("physics", "forces", "Hooke's law", "de");
    expect(found?.formula.name).toBe(GERMAN_SHEETS.physics.forces.formulas["Hooke's law"].name);
    expect(found?.topic.name).toBe(GERMAN_SHEETS.physics.forces.name);
  });
});
