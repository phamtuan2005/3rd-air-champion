import { describe, expect, it } from "vitest";
import { normaliseDisplayMath, splitSideBySide } from "./markdown";

describe("splitSideBySide", () => {
  it("puts equations set side by side with \\qquad on their own lines", () => {
    expect(splitSideBySide(String.raw`v = u + at \qquad s = ut \qquad v^2 = u^2 + 2as`)).toEqual([
      "v = u + at",
      "s = ut",
      "v^2 = u^2 + 2as",
    ]);
  });

  it("leaves a \\qquad inside braces, and other commands starting with qquad, where they are", () => {
    const inBraces = String.raw`\text{a \qquad b} = 1`;
    expect(splitSideBySide(inBraces)).toEqual([inBraces]);
    expect(splitSideBySide(String.raw`\{ a \} \qquad b`)).toEqual([String.raw`\{ a \}`, "b"]);
    expect(splitSideBySide(String.raw`a \quad b`)).toEqual([String.raw`a \quad b`]);
  });
});

describe("normaliseDisplayMath", () => {
  it("turns a one-line $$...$$ into a display block, which otherwise renders inline and wraps", () => {
    expect(normaliseDisplayMath("so\n\n$$T = m(g + a)$$\n\ndone")).toBe("so\n\n$$\nT = m(g + a)\n$$\n\ndone");
  });

  it("leaves inline maths, existing blocks and $$ inside a sentence alone", () => {
    const untouched = ["the force $F = ma$ acts", "$$\nF = ma\n$$", "costs $$5 and $$6", "$$$$"];
    for (const text of untouched) expect(normaliseDisplayMath(text)).toBe(text);
  });

  it("keeps list indentation so a formula stays inside its list item", () => {
    expect(normaliseDisplayMath("- step\n  $$x^2$$")).toBe("- step\n  $$\n  x^2\n  $$");
  });
});
