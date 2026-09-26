// Undo and redo for the workspace. Each change keeps the whole previous state,
// which is cheap because states are never mutated, only replaced.

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  /**
   * What the last change was part of. A change with the same key replaces the
   * last step instead of adding one, so dragging a box across the board, or
   * typing a sentence, is one undo rather than a hundred.
   */
  lastKey: string | null;
}

// Enough to undo a long stretch of work, without keeping every stroke of a
// whole evening in memory.
const LIMIT = 200;

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [], lastKey: null });

export function change<T>(history: History<T>, next: T, key: string | null = null): History<T> {
  if (next === history.present) return history;
  if (key !== null && key === history.lastKey) return { ...history, present: next, future: [] };
  return { past: [...history.past, history.present].slice(-LIMIT), present: next, future: [], lastKey: key };
}

export function undo<T>(history: History<T>): History<T> {
  if (history.past.length === 0) return history;
  return {
    past: history.past.slice(0, -1),
    present: history.past[history.past.length - 1],
    future: [history.present, ...history.future],
    lastKey: null,
  };
}

export function redo<T>(history: History<T>): History<T> {
  if (history.future.length === 0) return history;
  return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1), lastKey: null };
}
