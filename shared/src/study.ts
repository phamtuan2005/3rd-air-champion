import { z } from "zod";
import { LANGUAGES } from "./language.js";
import type { SubjectId } from "./subjects.js";

// These schemas are sent to Claude as structured-output formats, so they avoid
// .int(), .min(), .max() and .optional(): the API accepts only part of JSON
// Schema, and a constraint it cannot enforce is better checked in tidy*() below.
// The .describe() text is what Claude reads, so it is written for Claude.

const markdown = (what: string) =>
  z
    .string()
    .describe(
      `${what}. Markdown. Maths in LaTeX: $...$ inline, $$...$$ on its own line. Chemical formulas and equations with mhchem, e.g. $\\ce{2H2 + O2 -> 2H2O}$.`,
    );

export const SummarySchema = z.object({
  title: z.string(),
  summary: markdown("The summary itself, organised under ## headings"),
  key_terms: z.array(z.object({ term: z.string(), definition: markdown("Definition") })),
  key_formulas: z.array(
    z.object({
      name: z.string(),
      latex: z.string().describe("LaTeX without surrounding $ signs"),
      meaning: markdown("What each symbol stands for, with units where they apply"),
    }),
  ),
  common_mistakes: z.array(markdown("A mistake students often make and how to avoid it")),
});

export const OverviewSchema = z.object({
  title: z.string(),
  big_picture: markdown("Two or three sentences on what this material is about and why it matters"),
  prerequisites: z.array(z.string()).describe("What a student should already know"),
  topics: z.array(
    z.object({
      name: z.string(),
      description: markdown("What the topic covers"),
      key_points: z.array(markdown("One point")),
      exam_weight: z
        .enum(["low", "medium", "high"])
        .describe("How much this topic usually counts in exams"),
    }),
  ),
  connections: z.array(markdown("How two topics depend on or relate to each other")),
  revision_order: z
    .array(z.object({ step: z.string(), why: z.string() }))
    .describe("The order to revise the topics in, and why"),
});

export const QuizSchema = z.object({
  title: z.string(),
  questions: z.array(
    z.object({
      question: markdown("The question"),
      options: z.array(markdown("One answer option")).describe("Four options"),
      correct_option: z.number().describe("Zero-based index into options"),
      explanation: markdown("Why the correct option is right and the tempting wrong ones are wrong"),
      topic: z.string(),
    }),
  ),
});

export const ExamSchema = z.object({
  title: z.string(),
  duration_minutes: z.number(),
  instructions: markdown("Instructions shown on the front of the paper"),
  questions: z.array(
    z.object({
      prompt: markdown("The question, including any parts (a), (b), ..."),
      marks: z.number(),
      topic: z.string(),
      mark_scheme: z.array(
        z.object({
          point: markdown("What earns the marks"),
          marks: z.number(),
        }),
      ),
      worked_solution: markdown("A full worked solution"),
    }),
  ),
});

export type Summary = z.infer<typeof SummarySchema>;
export type Overview = z.infer<typeof OverviewSchema>;
export type Quiz = z.infer<typeof QuizSchema>;
export type QuizQuestion = Quiz["questions"][number];
export type Exam = z.infer<typeof ExamSchema>;
export type ExamQuestion = Exam["questions"][number];

export const STUDY_KINDS = ["summary", "overview", "quiz", "exam"] as const;
export type StudyKind = (typeof STUDY_KINDS)[number];

export function isStudyKind(value: unknown): value is StudyKind {
  return typeof value === "string" && (STUDY_KINDS as readonly string[]).includes(value);
}

export interface StudyContentByKind {
  summary: Summary;
  overview: Overview;
  quiz: Quiz;
  exam: Exam;
}

export const STUDY_SCHEMAS = {
  summary: SummarySchema,
  overview: OverviewSchema,
  quiz: QuizSchema,
  exam: ExamSchema,
} as const;

export const DIFFICULTIES = ["foundation", "standard", "advanced"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const QUIZ_LENGTHS = [5, 10, 15] as const;
export const EXAM_MINUTES = [30, 60, 90] as const;

export const StudyOptionsSchema = z.object({
  difficulty: z.enum(DIFFICULTIES).default("standard"),
  questionCount: z.union([z.literal(5), z.literal(10), z.literal(15)]).default(10),
  examMinutes: z.union([z.literal(30), z.literal(60), z.literal(90)]).default(60),
  // The language the student has TiLearn in, not the language of the upload:
  // a German student revising from English slides wants German notes.
  language: z.enum(LANGUAGES).default("en"),
});
export type StudyOptions = z.infer<typeof StudyOptionsSchema>;

export type MaterialSource =
  | { kind: "file"; fileName: string; mediaType: string; bytes: number }
  | { kind: "text"; characters: number }
  | { kind: "topic"; topic: string };

export interface Material {
  id: string;
  subject: SubjectId;
  title: string;
  source: MaterialSource;
  createdAt: string;
  /** Which study kinds have been generated, and when. */
  study: Partial<Record<StudyKind, string>>;
}

export interface StudyItem<K extends StudyKind = StudyKind> {
  kind: K;
  options: StudyOptions;
  generatedAt: string;
  content: StudyContentByKind[K];
}
