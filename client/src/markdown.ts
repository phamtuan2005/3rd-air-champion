// remark-math only treats $$ as a display block when the delimiters sit on
// their own lines. Written as "$$ T = m(g + a) $$" on one line it becomes inline
// maths, and a long worked solution wraps mid-formula. Claude writes both forms,
// so a line that is nothing but $$...$$ is rewritten into the block form.
export function normaliseDisplayMath(markdown: string): string {
  return markdown.replace(/^([ \t]*)\$\$(?!\$)(.+?)\$\$[ \t]*$/gm, (_line, indent: string, body: string) =>
    body.trim() ? `${indent}$$\n${indent}${body.trim()}\n${indent}$$` : _line,
  );
}
