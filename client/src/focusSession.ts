// Focus mode and exam mode: the parts that need no browser, so they can be
// tested. The provider in focus.tsx does the watching; this decides what a
// saved session means and how a clock reads.

export type FocusKind = "focus" | "exam";

export interface FocusSession {
  kind: FocusKind;
  /** The one page the student may be on while it lasts. */
  path: string;
  startedAt: number;
  /** When an exam's time runs out. Null for focus mode, which just counts up. */
  endsAt: number | null;
  /** How many times the student went to another tab, window or app. */
  leaves: number;
}

export interface FocusEnded {
  kind: FocusKind;
  minutes: number;
  leaves: number;
  timeUp: boolean;
}

export const FOCUS_STORAGE_KEY = "tilearn.focus";

/**
 * A session saved in this tab, or null when there is none or it is not one we
 * wrote. Kept in sessionStorage, not localStorage: a reload must not be a way
 * out, but a session must not follow the student into every new tab either,
 * or a tab left open last week would lock today's.
 */
export function readSession(raw: string | null): FocusSession | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<FocusSession>;
    if (s.kind !== "focus" && s.kind !== "exam") return null;
    if (typeof s.path !== "string" || !s.path.startsWith("/")) return null;
    if (typeof s.startedAt !== "number" || !Number.isFinite(s.startedAt)) return null;
    if (s.endsAt !== null && (typeof s.endsAt !== "number" || !Number.isFinite(s.endsAt))) return null;
    // An exam is the only kind with a clock to run out; focus mode without one
    // would never end on its own, which is the point.
    if (s.kind === "exam" && s.endsAt === null) return null;
    const leaves = typeof s.leaves === "number" && s.leaves >= 0 ? Math.floor(s.leaves) : 0;
    return { kind: s.kind, path: s.path, startedAt: s.startedAt, endsAt: s.endsAt, leaves };
  } catch {
    return null;
  }
}

export function timeIsUp(session: FocusSession, now: number): boolean {
  return session.endsAt !== null && now >= session.endsAt;
}

/** What the student sees when it ends. Minutes are whole and never below 1, so a short go doesn't read as "0 min". */
export function endSession(session: FocusSession, now: number): FocusEnded {
  const until = session.endsAt !== null ? Math.min(now, session.endsAt) : now;
  return {
    kind: session.kind,
    minutes: Math.max(1, Math.round((until - session.startedAt) / 60_000)),
    leaves: session.leaves,
    timeUp: timeIsUp(session, now),
  };
}

/** "4:05", or "1:02:09" past an hour. The time left for an exam, the time so far for focus mode. */
export function focusClock(session: FocusSession, now: number): string {
  const ms = session.endsAt !== null ? Math.max(0, session.endsAt - now) : Math.max(0, now - session.startedAt);
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/**
 * Whether following this link would leave the page the session is on. A link
 * to the same page (an anchor further down, say) is fine; anything else in
 * TiLearn, and anything outside it, is not.
 */
export function leavesPage(href: string, session: FocusSession, currentUrl: string): boolean {
  // Resolved against the page itself, not the site root, so a bare "#q3"
  // stays on this page.
  let url: URL;
  try {
    url = new URL(href, currentUrl);
  } catch {
    return true;
  }
  return url.origin !== new URL(currentUrl).origin || url.pathname !== session.path;
}

// ---- A focus session's attempt ----------------------------------------------
//
// Focus mode opens a clean copy of a document: the upload as it was, without
// the marks or edits the student has made on it since, so their own notes
// can't be used as a crib sheet. What they write during the session is kept
// in this tab until it ends, then saved as a new copy (see the server's
// /attempts), and the original is never touched.

export const ATTEMPT_STORAGE_KEY = "tilearn.focus.attempt";

export interface AttemptDraft {
  materialId: string;
  /**
   * Uploaded just now, for this session. It has no marks to protect, so the
   * attempt is saved straight onto it rather than onto a second copy of the
   * same file.
   */
  fresh: boolean;
  annotations: unknown[];
  editedText: string | null;
}

/** The draft for this document, or null. A draft for another one is not ours to use. */
export function readDraft(raw: string | null, materialId: string): AttemptDraft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<AttemptDraft>;
    if (d.materialId !== materialId || !Array.isArray(d.annotations)) return null;
    return {
      materialId,
      fresh: d.fresh === true,
      annotations: d.annotations,
      editedText: typeof d.editedText === "string" ? d.editedText : null,
    };
  } catch {
    return null;
  }
}

/** Whether there is anything to save. A session where nothing was written leaves no empty copy behind. */
export function hasWork(draft: Pick<AttemptDraft, "annotations" | "editedText">): boolean {
  return draft.annotations.length > 0 || draft.editedText !== null;
}
