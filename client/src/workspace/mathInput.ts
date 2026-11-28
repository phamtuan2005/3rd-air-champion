// The symbol palette's insertions. Students should not need to know LaTeX to
// write a fraction, so each button puts the right code in, in maths mode, and
// leaves the cursor where the next thing goes.

export interface Snippet {
  id: string;
  /** What the button shows. */
  label: string;
  /**
   * The LaTeX to insert. "#" marks where the selected text goes, or the
   * cursor when nothing is selected.
   */
  latex: string;
  /** For chemistry: the form to insert when already inside \ce{...}. */
  inCe?: string;
  /** Markdown rather than maths: inserted as it is, not between $ signs. */
  plain?: boolean;
}

export const SNIPPET_GROUPS = ["maths", "greek", "chemistry", "physics", "text"] as const;
export type SnippetGroup = (typeof SNIPPET_GROUPS)[number];

const greek = (pairs: [string, string][]): Snippet[] => pairs.map(([label, name]) => ({ id: name, label, latex: `\\${name} ` }));

export const SNIPPETS: Record<SnippetGroup, Snippet[]> = {
  maths: [
    { id: "fraction", label: "a⁄b", latex: "\\frac{#}{}" },
    { id: "root", label: "√", latex: "\\sqrt{#}" },
    { id: "nthRoot", label: "ⁿ√", latex: "\\sqrt[n]{#}" },
    { id: "power", label: "xⁿ", latex: "#^{}" },
    { id: "subscript", label: "xₙ", latex: "#_{}" },
    { id: "times", label: "×", latex: "\\times " },
    { id: "divide", label: "÷", latex: "\\div " },
    { id: "plusMinus", label: "±", latex: "\\pm " },
    { id: "le", label: "≤", latex: "\\le " },
    { id: "ge", label: "≥", latex: "\\ge " },
    { id: "ne", label: "≠", latex: "\\ne " },
    { id: "approx", label: "≈", latex: "\\approx " },
    { id: "infinity", label: "∞", latex: "\\infty " },
    { id: "sum", label: "Σ", latex: "\\sum_{i=1}^{n} #" },
    { id: "integral", label: "∫", latex: "\\int_{a}^{b} # \\, dx" },
    { id: "limit", label: "lim", latex: "\\lim_{x \\to #} " },
    { id: "derivative", label: "d⁄dx", latex: "\\frac{d#}{dx}" },
    { id: "partial", label: "∂", latex: "\\frac{\\partial #}{\\partial x}" },
    { id: "brackets", label: "( )", latex: "\\left( # \\right)" },
    { id: "abs", label: "|x|", latex: "\\left| # \\right|" },
    { id: "degree", label: "°", latex: "^\\circ" },
    { id: "angle", label: "∠", latex: "\\angle " },
  ],
  greek: greek([
    ["α", "alpha"],
    ["β", "beta"],
    ["γ", "gamma"],
    ["δ", "delta"],
    ["Δ", "Delta"],
    ["ε", "varepsilon"],
    ["θ", "theta"],
    ["λ", "lambda"],
    ["μ", "mu"],
    ["ν", "nu"],
    ["π", "pi"],
    ["ρ", "rho"],
    ["σ", "sigma"],
    ["Σ", "Sigma"],
    ["τ", "tau"],
    ["φ", "varphi"],
    ["ω", "omega"],
    ["Ω", "Omega"],
  ]),
  // mhchem: inside \ce{...} an arrow is just "->"; outside it needs its own.
  chemistry: [
    { id: "chemFormula", label: "H₂O", latex: "\\ce{#}" },
    { id: "reaction", label: "→", latex: "\\ce{# -> }", inCe: " -> " },
    { id: "equilibrium", label: "⇌", latex: "\\ce{# <=> }", inCe: " <=> " },
    { id: "heat", label: "→Δ", latex: "\\ce{# ->[\\Delta] }", inCe: " ->[\\Delta] " },
    { id: "charge", label: "⁺/⁻", latex: "\\ce{#^{+}}", inCe: "^{+}" },
    { id: "electron", label: "e⁻", latex: "\\ce{e-}", inCe: "e-" },
    { id: "solid", label: "(s)", latex: "\\ce{(s)}", inCe: "(s)" },
    { id: "liquid", label: "(l)", latex: "\\ce{(l)}", inCe: "(l)" },
    { id: "gas", label: "(g)", latex: "\\ce{(g)}", inCe: "(g)" },
    { id: "aqueous", label: "(aq)", latex: "\\ce{(aq)}", inCe: "(aq)" },
    { id: "precipitate", label: "↓", latex: "\\ce{v}", inCe: " v" },
    { id: "gasGiven", label: "↑", latex: "\\ce{^}", inCe: " ^" },
    { id: "hydrate", label: "·", latex: "\\ce{*}", inCe: " * " },
    { id: "concentration", label: "[X]", latex: "[\\ce{#}]" },
  ],
  physics: [
    { id: "scientific", label: "×10ⁿ", latex: "# \\times 10^{}" },
    { id: "unit", label: "unit", latex: "\\,\\text{#}" },
    { id: "speed", label: "m s⁻¹", latex: "\\,\\text{m}\\,\\text{s}^{-1}" },
    { id: "acceleration", label: "m s⁻²", latex: "\\,\\text{m}\\,\\text{s}^{-2}" },
    { id: "newton", label: "N", latex: "\\,\\text{N}" },
    { id: "joule", label: "J", latex: "\\,\\text{J}" },
    { id: "ohm", label: "Ω", latex: "\\,\\Omega" },
    { id: "celsius", label: "°C", latex: "\\,^\\circ\\text{C}" },
    { id: "mol", label: "mol", latex: "\\,\\text{mol}" },
    { id: "vector", label: "v⃗", latex: "\\vec{#}" },
    { id: "dot", label: "ẋ", latex: "\\dot{#}" },
    { id: "mean", label: "x̄", latex: "\\bar{#}" },
    { id: "change", label: "Δx", latex: "\\Delta #" },
    { id: "proportional", label: "∝", latex: "\\propto " },
    { id: "hbar", label: "ħ", latex: "\\hbar " },
  ],
  text: [
    { id: "bold", label: "B", latex: "**#**", plain: true },
    { id: "italic", label: "I", latex: "*#*", plain: true },
    { id: "bullet", label: "•", latex: "\n- #", plain: true },
    { id: "displayMaths", label: "$$", latex: "\n$$\n#\n$$\n", plain: true },
  ],
};

/** Whether the position is inside $...$ maths: an odd number of unescaped $ before it. */
export function inMaths(text: string, position: number): boolean {
  let count = 0;
  for (let i = 0; i < position; i++) if (text[i] === "$" && text[i - 1] !== "\\") count++;
  return count % 2 === 1;
}

/** Whether the position is inside an unclosed \ce{...}. */
export function inCe(text: string, position: number): boolean {
  const start = text.lastIndexOf("\\ce{", position - 1);
  if (start < 0) return false;
  let depth = 0;
  for (let i = start + 3; i < position; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}") depth--;
  }
  return depth > 0;
}

/**
 * Puts a snippet in at the selection. The selected text goes where the
 * snippet has "#", and the cursor after it (or at "#" when nothing was
 * selected). Maths is wrapped in $ signs unless the cursor is already in maths.
 */
export function insertSnippet(text: string, start: number, end: number, snippet: Snippet): { text: string; cursor: number } {
  const selected = text.slice(start, end);
  const maths = inMaths(text, start);
  const raw = maths && snippet.inCe && inCe(text, start) ? snippet.inCe : snippet.latex;
  const hole = raw.indexOf("#");
  const body = hole < 0 ? raw : raw.slice(0, hole) + selected + raw.slice(hole + 1);
  const wrap = !snippet.plain && !maths;
  // New maths straight after a closing $ (or straight before an opening one)
  // made "$t$$\alpha$", and $$ is display maths: the whole cell turned into an
  // error. A space between the two keeps them two formulas.
  const before = wrap && text[start - 1] === "$" ? " " : "";
  const after = wrap && text[end] === "$" ? " " : "";
  const inserted = wrap ? `${before}$${body}$${after}` : body;
  const offset = wrap ? 1 + before.length : 0;
  const cursor = start + offset + (hole < 0 ? body.length : hole + selected.length);
  return { text: text.slice(0, start) + inserted + text.slice(end), cursor };
}
