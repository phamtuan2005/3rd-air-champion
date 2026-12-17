import { describe, expect, it } from "vitest";
import { englishName } from "./germanNames.js";

// Each pair is a name from German school chemistry and the English IUPAC name
// for the SAME molecule. A wrong English name could still be a valid one and
// draw a different molecule without any error, so these are checked by hand.
describe("German names into English for the name lookup", () => {
  it.each([
    ["Methan", "methane"],
    ["Ethen", "ethene"],
    ["Ethin", "ethyne"],
    ["But-2-en", "but-2-ene"],
    ["Buta-1,3-dien", "buta-1,3-diene"],
    ["Propanon", "propanone"],
    ["Pentan-2-on", "pentan-2-one"],
    ["Pent-3-en-2-on", "pent-3-en-2-one"],
    ["Ethandiol", "ethanediol"],
    ["Ethan-1,2-diol", "ethane-1,2-diol"],
    ["Cyclohexan-1,4-dion", "cyclohexane-1,4-dione"],
    ["Ethansäure", "ethanoic acid"],
    ["2-Hydroxypropansäure", "2-hydroxypropanoic acid"],
    ["Butandisäure", "butanedioic acid"],
    ["Propensäure", "propenoic acid"],
    ["Benzoesäure", "benzoic acid"],
    ["Cyclohexancarbonsäure", "cyclohexanecarboxylic acid"],
    ["Dichlormethan", "dichloromethane"],
    ["2-Brom-2-methylpropan", "2-bromo-2-methylpropane"],
    ["Trichlormethan", "trichloromethane"],
    ["Iodethan", "iodoethane"],
    ["Methylbenzol", "methylbenzene"],
    ["Ethylamin", "ethylamine"],
    ["Ethannitril", "ethanenitrile"],
  ])("%s is %s", (german, english) => {
    expect(englishName(german)).toBe(english);
  });

  it("leaves a name that is already English alone", () => {
    // But-3-en-2-ol is spelt the same in both languages.
    for (const name of ["propan-2-ol", "But-3-en-2-ol", "chloromethane", "ethanoic acid", "2-methylbutane"]) expect(englishName(name)).toBeNull();
  });
});
