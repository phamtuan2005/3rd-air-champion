import { z } from "zod";
import { LANGUAGES, type Language } from "./language.js";
import type { SubjectId } from "./subjects.js";
import type { WorkspaceSummary } from "./workspace.js";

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
  /**
   * Null for a student's own document added from the home page's notes box,
   * which belongs to no subject. It gets a workspace but no summary, quiz or
   * exam: those are written for a subject, by a tutor for that subject.
   */
  subject: SubjectId | null;
  title: string;
  source: MaterialSource;
  createdAt: string;
  /** Which study kinds have been generated, and when. */
  study: Partial<Record<StudyKind, string>>;
  /**
   * What the student has done in the workspace, so the home page can list
   * their notes without opening every workspace. Missing until the first save.
   */
  workspace?: WorkspaceSummary;
  /**
   * The notes-box folder this document is filed in. Missing when it is in
   * none, which is every document made before folders existed, so nothing
   * old needs rewriting. Only subject-less documents are ever filed.
   */
  folderId?: string;
}

/** A folder in the home page's notes box, grouping the student's own documents. */
export interface NoteFolder {
  id: string;
  name: string;
  createdAt: string;
}

export const MAX_FOLDER_NAME = 60;

/** A material filed under a subject: everything except the notes box's own documents. */
export type SubjectMaterial = Material & { subject: SubjectId };

export function hasSubject(material: Material): material is SubjectMaterial {
  return material.subject !== null;
}

export interface StudyItem<K extends StudyKind = StudyKind> {
  kind: K;
  options: StudyOptions;
  generatedAt: string;
  content: StudyContentByKind[K];
}

// A formula explanation is not one of the four study kinds above: it belongs to
// a formula on the hand-written sheet, not to a student's material, so every
// student sees the same one and it is made at most once per language. The sheet
// itself stays hand-written — this explains the formula the sheet shows, and
// never replaces it.
export const FormulaExplanationSchema = z.object({
  in_short: markdown("Two or three sentences in plain words: what the formula says and what a student uses it for"),
  symbols: z.array(
    z.object({
      symbol: z.string().describe("The symbol as it appears in the formula, LaTeX without surrounding $ signs"),
      name: z.string().describe("What the symbol is called"),
      unit: z
        .string()
        .describe("Its unit, LaTeX without surrounding $ signs. An empty string when the quantity has no unit"),
      meaning: markdown(
        "What this quantity is, and what happens to the result when it gets bigger or smaller. This is the part a student is stuck on, so be concrete",
      ),
    }),
  ),
  derivation: z.object({
    start: markdown(
      "Where the formula comes from: the definition, law or earlier formula it is built on. When it is itself a definition and there is nothing to derive, say that plainly instead of inventing a derivation",
    ),
    steps: z
      .array(
        z.object({
          maths: z
            .string()
            .describe("The line of maths for this step, LaTeX without surrounding $ signs. An empty string when the step is words only"),
          why: markdown("Why this step is allowed and what it gets you"),
        }),
      )
      .describe("The steps from the starting point to the formula. An empty array when the formula is a definition"),
  }),
  conditions: z.array(markdown("One condition or assumption the formula needs, and what goes wrong when it does not hold")),
  in_context: z.array(
    markdown("One real situation a student would meet, saying what the formula tells you there and what the numbers mean"),
  ),
  pitfalls: z.array(markdown("One mistake students make with this formula and how to avoid it")),
});

export type FormulaExplanation = z.infer<typeof FormulaExplanationSchema>;

/**
 * Which formula an explanation belongs to. `formula` is always the ENGLISH
 * name, because that is what the German sheet is keyed by too: a student who
 * switches language gets the German explanation of the same formula rather
 * than paying for a second one under a German name.
 */
export interface FormulaKey {
  subject: SubjectId;
  topicId: string;
  formula: string;
  language: Language;
}

export interface FormulaExplanationItem extends FormulaKey {
  generatedAt: string;
  content: FormulaExplanation;
}
