// German IUPAC names into English ones, for OPSIN, which reads only English.
//
// German school chemistry writes the same names with German endings and
// prefixes: Ethansäure for ethanoic acid, But-2-en for but-2-ene,
// Dichlormethan for dichloromethane. Without this, a German student typing
// the name from their own textbook was told TiLearn couldn't draw it.
//
// Deliberately small: only the regular endings and prefixes school chemistry
// uses, applied to whole words. A rule that fired inside a word could turn a
// name into a different, valid one, and draw the wrong molecule with no error.
// The server tries the name as typed first, and the student is shown the
// English name it was read as, so a translation is always visible.

// Applied in order, to each lower-case word. Longer endings come before the
// shorter ones they end in (-ansäure before -an, -amin before -in).
const ENDINGS: [RegExp, string][] = [
  [/benzoesäure$/, "benzoic acid"],
  [/carbonsäure$/, "carboxylic acid"],
  [/disäure$/, "edioic acid"],
  [/ansäure$/, "anoic acid"],
  [/ensäure$/, "enoic acid"],
  [/insäure$/, "ynoic acid"],
  [/säure$/, "oic acid"],
  [/benzol$/, "benzene"],
  [/toluol$/, "toluene"],
  [/amin$/, "amine"],
  [/nitril$/, "nitrile"],
  [/an$/, "ane"],
  [/en$/, "ene"],
  [/in$/, "yne"],
  [/on$/, "one"],
];

// The halogen prefixes drop their o in German (Chlormethan, chloromethane).
// Only where the next letter is not already the o, so chloro- is left alone.
const PREFIXES: [RegExp, string][] = [
  [/chlor(?!o)/g, "chloro"],
  [/brom(?!o)/g, "bromo"],
  [/fluor(?!o)/g, "fluoro"],
  [/(?:iod|jod)(?!o)/g, "iodo"],
];

/** The English name for a German one, or null when there is nothing to change. */
export function englishName(name: string): string | null {
  const lower = name.trim().toLowerCase();
  // Words are runs of letters; the locants, hyphens, commas and brackets
  // between them stay as they are ("But-2-en" → "but" "-2-" "en").
  const english = lower.replace(/\p{L}+/gu, (word) => {
    let w = word;
    for (const [pattern, replacement] of PREFIXES) w = w.replace(pattern, replacement);
    // English keeps the e of -ane and -ene before an ending that starts with
    // a consonant, where German drops it: Ethandiol, ethanediol;
    // Cyclohexancarbonsäure, cyclohexanecarboxylic acid. Only before these
    // endings, so "an" in the middle of anything else is left alone.
    w = w.replace(/(an|en)(?=(?:diol|triol|dion|dial|nitril|carbonsäure|thiol)$)/, "$1e");
    for (const [pattern, replacement] of ENDINGS) {
      if (pattern.test(w)) return w.replace(pattern, replacement);
    }
    return w;
  }).replace(/(an|en|yn)e(-[\d,]+-)(?=[aeiouy])/g, "$1$2");
  // That last step: English, like German, drops the e of -ane, -ene, -yne
  // before an ending that starts with a vowel. "But-3-en-2-ol" came out of
  // the word rules as "but-3-ene-2-ol" and goes back to "but-3-en-2-ol".
  return english === lower ? null : english;
}
