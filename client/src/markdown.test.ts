import { describe, expect, it } from "vitest";
import { normaliseDisplayMath } from "./markdown";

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
