import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { bookHtml } from "./tibookForAgents";
import { STRUCTURED_DATA_ID } from "./tibookStructuredData";

// "/" became TiBook and TiMag moved to /mag on 2026-12-18, after chatbots
// showed booktthouse.com as "TiMag". index.html's own script names the app in
// the tab before React boots; every path it does not list must be TiBook, so a
// guest never sees the host's app named.
const INDEX = readFileSync(resolve(__dirname, "../../index.html"), "utf8");
const headScript = INDEX.match(/<script>(\s*\/\/ Three apps, one build\.[\s\S]*?)<\/script>/)![1];

const titleFor = (pathname: string) => {
  const els: Record<string, { href?: string; content?: string }> = {};
  const document = {
    title: "",
    getElementById: (id: string) => (els[id] ??= {}),
  };
  new Function("window", "document", headScript)({ location: { pathname } }, document);
  return { title: document.title, manifest: els["pwa-manifest"].href };
};

describe("which app a path names", () => {
  it("is TiBook at / and /book, with TiBook's install manifest", () => {
    for (const p of ["/", "/book"]) {
      expect(titleFor(p)).toEqual({ title: "TiBook", manifest: "/tibookmanifest.webmanifest?v=2" });
    }
  });

  it("is TiMag at /mag and its sign-in, TiWork at /work", () => {
    expect(titleFor("/mag").title).toBe("TiMag");
    expect(titleFor("/login").title).toBe("TiMag");
    expect(titleFor("/work").title).toBe("TiWork");
  });

  it("is TiBook in the built page's first bytes, which is all a chatbot reads", () => {
    const built = bookHtml(INDEX, "https://tibook.test", STRUCTURED_DATA_ID);
    expect(built).toContain("<title>TiBook");
    expect(built).not.toContain("<title>TiMag</title>");
  });
});
