import katex from "katex";
import "katex/contrib/mhchem";
import { describe, expect, it } from "vitest";
import { MESSAGES } from "../i18n/messages";
import { SNIPPETS, SNIPPET_GROUPS, inCe, inMaths, insertSnippet, type Snippet } from "./mathInput";

const find = (id: string): Snippet => Object.values(SNIPPETS).flat().find((s) => s.id === id)!;

describe("the symbol palette", () => {
  it("wraps maths in $ signs when the cursor is in plain text, and leaves it at the hole", () => {
    const { text, cursor } = insertSnippet("Speed ", 6, 6, find("fraction"));
    expect(text).toBe("Speed $\\frac{}{}$");
    expect(cursor).toBe("Speed $\\frac{".length);
  });

  it("keeps new maths apart from a formula it touches, so the two $ never make $$", () => {
    const { text, cursor } = insertSnippet("Time $t$", 8, 8, find("alpha"));
    // A Greek letter comes with a space after it, so typing can carry on.
    expect(text).toBe("Time $t$ $\\alpha $");
    expect(cursor).toBe("Time $t$ $\\alpha ".length);
    expect(insertSnippet("$x$", 0, 0, find("alpha")).text).toBe("$\\alpha $ $x$");
  });

  it("does not add $ signs inside maths that is already open", () => {
    expect(insertSnippet("$x + $", 5, 5, find("root")).text).toBe("$x + \\sqrt{}$");
  });

  it("puts a selection into the hole and the cursor after it", () => {
    const { text, cursor } = insertSnippet("$ab$", 1, 3, find("vector"));
    expect(text).toBe("$\\vec{ab}$");
    expect(cursor).toBe("$\\vec{ab".length);
  });

  it("writes a reaction arrow the short way inside a chemical equation, and in full outside one", () => {
    expect(insertSnippet("$\\ce{2H2 + O2}$", 13, 13, find("reaction")).text).toBe("$\\ce{2H2 + O2 -> }$");
    expect(insertSnippet("", 0, 0, find("reaction")).text).toBe("$\\ce{ -> }$");
    expect(inCe("$\\ce{H2O}$ and $", 15)).toBe(false);
  });

  it("puts plain formatting in without $ signs", () => {
    expect(insertSnippet("word", 0, 4, find("bold")).text).toBe("**word**");
  });

  it("ignores an escaped dollar when working out whether it is in maths", () => {
    expect(inMaths("costs \\$5 and ", 14)).toBe(false);
    expect(inMaths("$x", 2)).toBe(true);
  });

  // A button that inserted LaTeX KaTeX cannot draw would put red error text
  // in a student's notes, so every one is rendered here.
  it("inserts only maths that KaTeX can draw", () => {
    for (const group of SNIPPET_GROUPS) {
      for (const snippet of SNIPPETS[group]) {
        if (snippet.plain) continue;
        const filled = snippet.latex.replace("#", "x");
        expect(() => katex.renderToString(filled, { throwOnError: true }), `${group}/${snippet.id}: ${filled}`).not.toThrow();
        if (snippet.inCe) expect(() => katex.renderToString(`\\ce{A${snippet.inCe}B}`, { throwOnError: true }), snippet.id).not.toThrow();
      }
    }
  });

  it("names every button in both languages", () => {
    for (const snippet of Object.values(SNIPPETS).flat()) {
      if (/^[a-zA-Z]+$/.test(snippet.id) && SNIPPETS.greek.includes(snippet)) continue;
      expect(MESSAGES.en.math.names[snippet.id as keyof typeof MESSAGES.en.math.names], snippet.id).toBeTruthy();
      expect(MESSAGES.de.math.names[snippet.id as keyof typeof MESSAGES.de.math.names], snippet.id).toBeTruthy();
    }
  });
});
