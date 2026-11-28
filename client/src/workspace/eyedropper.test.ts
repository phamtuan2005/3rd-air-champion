import { describe, expect, it } from "vitest";
import { readScreenColour } from "./eyedropper";

// The browser eyedropper's answer, in either form the spec allows, comes out
// as the one form TiLearn saves.
describe("reading the eyedropper's colour", () => {
  it("takes hex as Chrome gives it", () => {
    expect(readScreenColour("#1A56DB")).toBe("#1a56db");
  });

  it("takes rgb() and rgba() as the spec also allows", () => {
    expect(readScreenColour("rgb(26, 86, 219)")).toBe("#1a56db");
    expect(readScreenColour("rgba(255,0,0,1)")).toBe("#ff0000");
    expect(readScreenColour("rgb(26 86 219)")).toBe("#1a56db");
  });

  it("gives up on anything else", () => {
    expect(readScreenColour("transparent")).toBeNull();
  });
});
