import * as chemistry from "openchemlib";
import { describe, expect, it } from "vitest";
import { chargeDirection, clearance, crosses, drawMolecule, formulaParts, lonePairsOf, pairDirections, positionsGuessed, spreadAngles, structureOf } from "./molecule";

describe("drawing a molecule", () => {
  it("draws a structure with its molecular formula, in the chosen ink", () => {
    const drawn = drawMolecule(chemistry, "CC(C)O", "#123456")!;
    expect(drawn.formula).toBe("C3H8O");
    const svg = decodeURIComponent(drawn.url.split(",")[1]);
    expect(svg).toContain("#123456");
    expect(svg).not.toContain("rgb(0,0,0)");
    // Butan-2-ol has a stereocentre the name leaves open; no stray warning text.
    expect(decodeURIComponent(drawMolecule(chemistry, "CCC(C)O", "#000000")!.url)).not.toContain("chirality");
  });

  it("counts the carbons outside a benzene ring", () => {
    expect(drawMolecule(chemistry, "CC1=CC=CC=C1", "#000000")!.chainCarbons).toBe(1);
    expect(drawMolecule(chemistry, "CCCCO", "#000000")!.chainCarbons).toBe(4);
  });

  it("gives nothing for a structure it can't read, rather than a wrong picture", () => {
    // An unclosed ring and an element that doesn't exist. (OpenChemLib quietly
    // closes an unclosed bracket, so a drawing is only as right as the SMILES
    // it is given: those come from OPSIN or PubChem, never typed by hand.)
    expect(drawMolecule(chemistry, "C1CC", "#000000")).toBeNull();
    expect(drawMolecule(chemistry, "[Zz]", "#000000")).toBeNull();
  });

  it("sets the numbers of a formula as subscripts", () => {
    expect(formulaParts("C2H6O")).toEqual([
      { text: "C", sub: false },
      { text: "2", sub: true },
      { text: "H", sub: false },
      { text: "6", sub: true },
      { text: "O", sub: false },
    ]);
  });
});

describe("Lewis structures", () => {
  const svgOf = (smiles: string, style: "lewis" | "condensed", pairs: "dots" | "bars" = "dots") =>
    decodeURIComponent(drawMolecule(chemistry, smiles, "#000000", style, pairs)!.url.split(",")[1]);

  it("counts lone pairs from the valence electrons", () => {
    expect(lonePairsOf("O", 0, 2)).toBe(2); // water's oxygen
    expect(lonePairsOf("N", 0, 3)).toBe(1); // ammonia
    expect(lonePairsOf("C", 0, 4)).toBe(0);
    expect(lonePairsOf("Cl", 0, 1)).toBe(3);
    expect(lonePairsOf("Cl", -1, 0)).toBe(4); // chloride
    expect(lonePairsOf("O", -1, 1)).toBe(3); // the nitro group's O⁻
    expect(lonePairsOf("N", 1, 4)).toBe(0); // and its N⁺
    // An element it doesn't know gets none, rather than a wrong number.
    expect(lonePairsOf("Fe", 0, 2)).toBe(0);
  });

  it("draws every atom, hydrogens included, and the right number of pairs", () => {
    const { atoms } = structureOf(chemistry, "CCO", "lewis");
    expect(atoms.map((a) => a.element).sort().join("")).toBe("CCHHHHHHO");
    expect(atoms.reduce((sum, a) => sum + a.lonePairs, 0)).toBe(2);
    // Two dots per pair in English, one bar per pair in German.
    expect(svgOf("O", "lewis", "dots").match(/<circle/g)).toHaveLength(4);
    expect(svgOf("O", "lewis", "bars").match(/<line[^>]*stroke-linecap/g)).toHaveLength(2);
  });

  it("gives each hydrogen a proper bond, not stacked on the oxygen", () => {
    const { atoms } = structureOf(chemistry, "O", "lewis");
    const [o, ...hs] = atoms;
    // 0.9 of a bond: H bonds are drawn a little shorter (H_BOND in molecule.ts).
    for (const h of hs) expect(Math.hypot(h.x - o.x, h.y - o.y)).toBeCloseTo(0.9, 2);
  });

  it("writes groups with their hydrogens in the simplified style, water as H₂O", () => {
    const { atoms } = structureOf(chemistry, "CCO", "condensed");
    expect(atoms.map((a) => `${a.element}${a.hydrogens}`)).toEqual(["C3", "C2", "O1"]);
    expect(svgOf("O", "condensed").indexOf(">H<")).toBeLessThan(svgOf("O", "condensed").indexOf(">O<"));
  });

  // Bonds that cross, or an atom on top of another or of a bond, make a Lewis
  // structure unreadable. Propan-2-ol and aspirin did both before the
  // hydrogens were placed by TiLearn (placeHydrogens).
  it.each([
    ["water", "O"],
    ["methane", "C"],
    ["ethanol", "CCO"],
    ["propan-2-ol", "CC(C)O"],
    ["2-methylpropane", "CC(C)C"],
    ["2,2-dimethylpropane", "CC(C)(C)C"],
    ["2-methylpropan-2-ol", "CC(C)(C)O"],
    ["2,2-dimethylbutane", "CCC(C)(C)C"],
    ["tetrachloromethane", "ClC(Cl)(Cl)Cl"],
    ["nitromethane", "C[N+](=O)[O-]"],
    ["butanoic acid", "CCCC(=O)O"],
    ["ethyl ethanoate", "CCOC(C)=O"],
    ["propanone", "CC(C)=O"],
    ["glycine", "NCC(=O)O"],
    ["lactic acid", "CC(O)C(=O)O"],
    ["glycerol", "OCC(O)CO"],
    ["cyclohexane", "C1CCCCC1"],
    ["benzene", "c1ccccc1"],
    ["methylbenzene", "Cc1ccccc1"],
    ["phenol", "Oc1ccccc1"],
    ["aspirin", "CC(=O)OC1=CC=CC=C1C(=O)O"],
    ["glucose (chain)", "OCC(O)C(O)C(O)C(O)C=O"],
    ["ethene", "C=C"],
    ["but-2-ene", "C/C=C/C"],
    ["methylamine", "CN"],
    ["urea", "NC(N)=O"],
  ])("draws %s with no bonds crossing and nothing on top of anything", (_name, smiles) => {
    const { atoms, bonds } = structureOf(chemistry, smiles, "lewis");
    for (let i = 0; i < atoms.length; i++) {
      for (let j = i + 1; j < atoms.length; j++) {
        expect(Math.hypot(atoms[i].x - atoms[j].x, atoms[i].y - atoms[j].y), `${atoms[i].element}${i}–${atoms[j].element}${j}`).toBeGreaterThan(0.6);
      }
    }
    for (let p = 0; p < bonds.length; p++) {
      for (let q = p + 1; q < bonds.length; q++) {
        const [a, b] = [bonds[p], bonds[q]];
        expect(crosses(atoms[a.a], atoms[a.b], atoms[b.a], atoms[b.b]), `bonds ${a.a}-${a.b} and ${b.a}-${b.b}`).toBe(false);
      }
    }
    for (let i = 0; i < atoms.length; i++) expect(clearance(atoms, bonds, i), `${atoms[i].element}${i}`).toBeGreaterThan(0.5);
  });

  it("draws an atom with four branches as a cross", () => {
    const { atoms, bonds } = structureOf(chemistry, "CCC(C)(C)C", "lewis");
    const centre = 2;
    const angles = bonds
      .filter((b) => (b.a === centre || b.b === centre) && atoms[b.a === centre ? b.b : b.a].element === "C")
      .map((b) => atoms[b.a === centre ? b.b : b.a])
      .map((o) => Math.atan2(o.y - atoms[centre].y, o.x - atoms[centre].x))
      .sort((a, b) => a - b);
    expect(angles).toHaveLength(4);
    for (let k = 1; k < 4; k++) expect(angles[k] - angles[k - 1]).toBeCloseTo(Math.PI / 2, 5);
  });

  it("spreads hydrogens through the free space: a CH₃ at a chain's end is a cross", () => {
    const deg = (r: number) => Math.round(((r * 180) / Math.PI + 360) % 360);
    expect(spreadAngles([0], 3).map(deg)).toEqual([90, 180, 270]);
    // A CH₂ between two bonds 120° apart: both H in the big gap, 80° apart.
    expect(spreadAngles([0, (2 * Math.PI) / 3], 2).map(deg)).toEqual([200, 280]);
  });

  it("puts lone pairs up, down, left and right before the diagonals", () => {
    const deg = (r: number) => Math.round(((r * 180) / Math.PI + 360) % 360);
    // A bond going right: the pairs go up, down and left, not on the diagonals.
    expect(pairDirections([0], 3).map(deg).sort((a, b) => a - b)).toEqual([90, 180, 270]);
    // Chloride with no bonds: all four sides.
    expect(pairDirections([], 4).map(deg).sort((a, b) => a - b)).toEqual([0, 90, 180, 270]);
  });

  it("keeps a charge out of the way of the bonds", () => {
    // Top right, unless a bond goes that way.
    expect(chargeDirection([Math.PI])).toBeCloseTo(-Math.PI / 4);
    expect(chargeDirection([-Math.PI / 4])).not.toBeCloseTo(-Math.PI / 4);
  });
});

describe("asking the student to check where the groups went", () => {
  const opsin = { source: "opsin" as const };
  it("asks when a name with no numbers could put its groups in more than one place", () => {
    // OPSIN reads this as ethane-1,1-diol; the student almost always means 1,2.
    expect(positionsGuessed("ethanediol", opsin, 2)).toBe(true);
    expect(positionsGuessed("butanol", opsin, 4)).toBe(true);
  });

  it("doesn't ask when the name gives the positions, or there's only one place for them", () => {
    expect(positionsGuessed("ethane-1,2-diol", opsin, 2)).toBe(false);
    expect(positionsGuessed("ethanol", opsin, 2)).toBe(false);
    expect(positionsGuessed("propanone", opsin, 3)).toBe(false);
    expect(positionsGuessed("methylbenzene", opsin, 1)).toBe(false);
    // A common name is one exact molecule.
    expect(positionsGuessed("caffeine", { source: "pubchem" }, 4)).toBe(false);
  });
});
