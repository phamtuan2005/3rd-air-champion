import type { MaterialSource, SubjectId } from "@tilearn/shared";
import type { Messages } from "./i18n/messages";

// Only the counts, so the subject page does not pull the formula sheets into
// the main bundle. formulas.test.ts fails if these fall out of step.
export const FORMULA_TOPIC_COUNTS: Record<SubjectId, number> = { maths: 8, physics: 13, chemistry: 11 };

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
