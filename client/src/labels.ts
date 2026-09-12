import type { MaterialSource, StudyKind } from "@tilearn/shared";

export const KIND_LABELS: Record<StudyKind, string> = {
  summary: "Summary",
  overview: "Overview",
  quiz: "Quiz",
  exam: "Mock exam",
};

export const KIND_BLURBS: Record<StudyKind, string> = {
  summary: "Every key idea, formula and term on one page, plus the mistakes students most often make.",
  overview: "How the topics fit together, what you need to know first, and the order to revise them in.",
  quiz: "Multiple-choice questions that tell you why each answer is right or wrong.",
  exam: "A timed paper in real exam style. Write your answers, then mark them against the mark scheme.",
};

export function describeSource(source: MaterialSource): string {
  switch (source.kind) {
    case "file":
      return `${source.fileName} (${formatBytes(source.bytes)})`;
    case "text":
      return `Pasted notes, ${source.characters.toLocaleString()} characters`;
    case "topic":
      return "Topic";
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${Number((bytes / 1024 / 1024).toFixed(1))} MB`;
}
