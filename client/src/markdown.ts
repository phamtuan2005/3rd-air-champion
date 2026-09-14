// remark-math only treats $$ as a display block when the delimiters sit on
// their own lines. Written as "$$ T = m(g + a) $$" on one line it becomes inline
// maths, and a long worked solution wraps mid-formula. Claude writes both forms,
// so a line that is nothing but $$...$$ is rewritten into the block form.
export function normaliseDisplayMath(markdown: string): string {
  return markdown.replace(/^([ \t]*)\$\$(?!\$)(.+?)\$\$[ \t]*$/gm, (_line, indent: string, body: string) =>
    body.trim() ? `${indent}$$\n${indent}${body.trim()}\n${indent}$$` : _line,
  );
}

// Display maths never wraps, so "v = u + at \qquad s = ut + ½at² \qquad ..."
// ran off the edge of a formula card. Equations set side by side with \qquad
// are split so each gets its own line. Only at the top level: a \qquad inside
// braces belongs to something like a \text{...} and must stay put.
export function splitSideBySide(latex: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < latex.length; i++) {
    const ch = latex[i];
    if (ch === "\\" && latex.startsWith("\\qquad", i) && !/[a-zA-Z]/.test(latex[i + 6] ?? "")) {
      if (depth === 0) {
        parts.push(latex.slice(start, i));
        start = i + 6;
      }
      i += 5;
    } else if (ch === "\\") {
      i++; // skip escaped characters such as \{ so they do not count as braces
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
    }
  }
  parts.push(latex.slice(start));
  return parts.map((p) => p.trim()).filter(Boolean);
}
