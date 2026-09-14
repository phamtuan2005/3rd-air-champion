import type { FormulaTopic } from "@tilearn/shared/formulas";

/**
 * Filters a formula sheet by what a student types. Every word must appear
 * somewhere, in any order, so "law snell" finds Snell's law. A topic whose own
 * name matches keeps all its formulas: searching "optics" should show optics.
 */
export function matchFormulas(topics: FormulaTopic[], query: string): FormulaTopic[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return topics;
  const matches = (text: string) => {
    const haystack = text.toLowerCase();
    return words.every((word) => haystack.includes(word));
  };

  return topics.flatMap((topic) => {
    // The name only, not the description: "half-life" appears in the nuclear
    // topic's description, and a student searching it wants the half-life
    // formulas, not all eight nuclear ones.
    if (matches(topic.name)) return [topic];
    const formulas = topic.formulas.filter((f) =>
      matches(`${topic.name} ${f.name} ${f.symbols ?? ""} ${f.note ?? ""} ${f.latex}`),
    );
    return formulas.length > 0 ? [{ ...topic, formulas }] : [];
  });
}
