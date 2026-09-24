import type { MaterialSource, SubjectId } from "@tilearn/shared";
import type { Messages } from "./i18n/messages";

// Only the counts, so the subject page does not pull the formula sheets into
// the main bundle. formulas.test.ts fails if these fall out of step.
export const FORMULA_TOPIC_COUNTS: Record<SubjectId, number> = { maths: 8, physics: 13, chemistry: 11, engineering: 12 };

export function describeSource(source: MaterialSource, t: Messages): string {
  switch (source.kind) {
    case "file":
      return t.source.file(source.fileName, formatBytes(source.bytes, t.locale));
    case "text":
      return t.source.text(source.characters.toLocaleString(t.locale));
    case "topic":
      return t.source.topic;
  }
}

/** "1.5 MB" in English, "1,5 MB" in German. */
export function formatBytes(bytes: number, locale: string): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString(locale)} KB`;
  return `${Number((bytes / 1024 / 1024).toFixed(1)).toLocaleString(locale)} MB`;
}

// Same idea for the practice sets, which are longer again. A zero means that
// subject has no problems written yet, and the subject page leaves the card out
// rather than linking to an empty page. practice.test.ts checks both numbers
// against the real sets.
export const PRACTICE_TOPIC_COUNTS: Record<SubjectId, number> = { maths: 8, physics: 12, chemistry: 10, engineering: 3 };
export const PRACTICE_PROBLEM_COUNTS: Record<SubjectId, number> = { maths: 48, physics: 72, chemistry: 60, engineering: 18 };
