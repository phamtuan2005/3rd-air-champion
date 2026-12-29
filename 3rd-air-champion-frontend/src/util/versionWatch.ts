// Brings an open TiMag onto the newest version by itself.
//
// Host, 2026-12-28: a payment confirmed itself, and TiMag still drew the stay
// as held "(R)" until a refresh. The server had moved; the TiMag on the phone
// had been open since before 2026-12-25, so it was running code without the
// calendar watch (util/calendarWatch) that would have redrawn it. A phone keeps
// TiMag open for days, and nothing told it a new version was out, so every fix
// reached the host only after a refresh they did not know they needed.
//
// Every deploy gives the main script a new name (assets/index-<hash>.js). So
// TiMag (and TiWork) asks for the page now and then and compares that name with its own.
// It reloads only when the host is not in the middle of something: no window
// open and no box being typed in. Otherwise it asks again next time.

import { startLivePoll } from "./livePoll";

const BUNDLE = /\/assets\/index-[\w-]+\.js/;

/** The main script's name in a page's HTML, or "" if it has none (the dev server). */
export const bundleIn = (html: string): string => BUNDLE.exec(html)?.[0] ?? "";

/**
 * Something the host may lose to a reload: a window (every TiMag window carries
 * modal-type or is a full-screen overlay; a MobilePanel that is closed only
 * slides away, translate-y-full) or a box with the cursor in it.
 */
export const BUSY_SELECTOR = ".modal-type:not(.translate-y-full), .fixed.inset-0";
export const hostIsBusy = (
  doc: Pick<Document, "querySelector"> & { activeElement: { tagName: string; isContentEditable?: boolean } | null } = document,
): boolean => {
  if (doc.querySelector(BUSY_SELECTOR)) return true;
  const el = doc.activeElement;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || !!el.isContentEditable);
};

/**
 * Checks when TiMag comes back to the front, and every half hour while it is on
 * screen. Returns a stop function. Does nothing on the dev server, whose page
 * has no built script to compare.
 */
export const startVersionWatch = (
  reload: () => void = () => window.location.reload(),
  readLive: () => Promise<string> = async () =>
    // A query string and no-store, so neither the browser nor CloudFront hands
    // back the page this TiMag was loaded from.
    bundleIn(await (await fetch(`/mag?version=${Date.now()}`, { cache: "no-store" })).text()),
): (() => void) => {
  const mine = bundleIn(document.querySelector<HTMLScriptElement>('script[src*="/assets/index-"]')?.src ?? "");
  if (!mine) return () => undefined;
  let asking = false;
  return startLivePoll(
    () => {
      if (asking) return;
      asking = true;
      readLive()
        .then((live) => {
          // "" is a page that could not be read (offline, a login page): no news.
          if (live && live !== mine && !hostIsBusy()) reload();
        })
        .catch(() => undefined)
        .finally(() => {
          asking = false;
        });
    },
    { visibleMs: 30 * 60_000, hiddenMs: 6 * 60 * 60_000, minGapMs: 60_000 },
  );
};
