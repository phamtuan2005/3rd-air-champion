import "katex/contrib/mhchem";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { normaliseDisplayMath } from "../markdown";

// Everything Claude writes is Markdown with LaTeX in it, so every piece of
// generated text goes through here. react-markdown does not render raw HTML,
// which keeps a crafted upload from injecting markup into the page.
//
// mhchem must register with the same KaTeX copy rehype-katex uses. If \ce{...}
// ever shows up red, check `npm ls katex` for a second copy.

export function Rich({ children, inline = false }: { children: string; inline?: boolean }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkMath]}
      rehypePlugins={[rehypeKatex]}
      components={inline ? { p: ({ children }) => <span>{children}</span> } : undefined}
    >
      {normaliseDisplayMath(children)}
    </ReactMarkdown>
  );
}

export function Formula({ latex }: { latex: string }) {
  return <Rich>{`$$\n${latex}\n$$`}</Rich>;
}
