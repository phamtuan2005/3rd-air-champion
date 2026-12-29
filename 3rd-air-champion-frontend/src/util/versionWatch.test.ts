import { describe, expect, it } from "vitest";
import { BUSY_SELECTOR, bundleIn, hostIsBusy } from "./versionWatch";

// Host, 2026-12-28: an open TiMag ran pre-update code for days and showed a
// paid stay as held until a refresh.

describe("bundleIn", () => {
  it("finds the built script's name, and nothing on the dev server", () => {
    expect(bundleIn('<script type="module" crossorigin src="/assets/index-BZ3ppVnV.js"></script>')).toBe("/assets/index-BZ3ppVnV.js");
    expect(bundleIn("https://booktthouse.com/assets/index-nOw3mdRz.js")).toBe("/assets/index-nOw3mdRz.js");
    expect(bundleIn('<script type="module" src="/src/main.tsx"></script>')).toBe("");
  });
});

describe("hostIsBusy", () => {
  // The page reduced to what hostIsBusy asks of it.
  const page = (windowOpen: boolean, focused: string | null = "BODY") => ({
    querySelector: (sel: string) => (sel === BUSY_SELECTOR && windowOpen ? ({} as Element) : null),
    activeElement: focused ? { tagName: focused } : null,
  });

  it("is free on the bare calendar", () => {
    expect(hostIsBusy(page(false))).toBe(false);
    expect(hostIsBusy(page(false, null))).toBe(false);
  });

  it("is busy with a window open", () => {
    expect(hostIsBusy(page(true))).toBe(true);
  });

  it("is busy while a box has the cursor", () => {
    expect(hostIsBusy(page(false, "INPUT"))).toBe(true);
    expect(hostIsBusy(page(false, "TEXTAREA"))).toBe(true);
    expect(hostIsBusy({ ...page(false), activeElement: { tagName: "DIV", isContentEditable: true } })).toBe(true);
  });
});
