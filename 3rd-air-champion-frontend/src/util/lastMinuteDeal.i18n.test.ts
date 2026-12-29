import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterAll, describe, expect, it, vi } from "vitest";
import { t, TiBookLanguageProvider } from "../contexts/TiBookLanguageContext";

// The deal tag is the one red line on a TiBook room card. A dictionary missing
// it shows a guest English mid-card, and a lost slot shows them no price, and
// neither fails a typecheck. So the tag is rendered in every language.

const DEAL_LINES: [string, Record<string, string>][] = [
  ["Tonight's deal: {price}", { price: "$59" }],
  ["Tomorrow's deal: {price}", { price: "$59" }],
  ["{date} deal: {price}", { date: "12/13", price: "$59" }],
  ["{n}% off", { n: "21" }],
];

const renderIn = (lang: string) => {
  vi.stubGlobal("localStorage", { getItem: () => lang, setItem: () => {} });
  renderToString(createElement(TiBookLanguageProvider, null));
};
afterAll(() => {
  renderIn("en");
  vi.unstubAllGlobals();
});

const fallback = (en: string, vars: Record<string, string>) => en.replace(/\{(\w+)\}/g, (_, k: string) => vars[k]);

describe.each(["en", "de", "zh", "ko", "es", "vi"])("the deal tag in %s", (lang) => {
  it("is translated, with its price and date filled in", () => {
    renderIn(lang);
    for (const [en, vars] of DEAL_LINES) {
      const shown = t(en, vars);
      expect(shown, en).not.toMatch(/\{\w+\}/);
      for (const v of Object.values(vars)) expect(shown, en).toContain(v);
      if (lang !== "en") expect(shown, en).not.toBe(fallback(en, vars));
    }
  });
});
