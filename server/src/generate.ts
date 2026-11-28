import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  FormulaExplanationSchema,
  STUDY_SCHEMAS,
  tidyExam,
  tidyFormulaExplanation,
  tidyQuiz,
  type FormulaExplanation,
  type Language,
  type StudyContentByKind,
  type StudyKind,
  type StudyOptions,
  type SubjectId,
} from "@tilearn/shared";
import type { Formula, FormulaTopic } from "@tilearn/shared/formulas";
import type { z } from "zod";
import { config } from "./config.js";
import type { GenerationProblem } from "./messages.js";
import { explainPrompt, systemPrompt, taskPrompt } from "./prompts.js";
import type { SavedSource } from "./store.js";
import { checkUpload } from "./uploads.js";

/**
 * A failure worth showing the student, as opposed to a bug. It carries which
 * problem it was, not the wording: the wording depends on the language of the
 * request, which is known where the error is answered, in app.ts.
 */
export class GenerationError extends Error {
  constructor(
    readonly problem: GenerationProblem,
    readonly status: number,
  ) {
    super(problem);
  }
}

export interface Generator {
  generate<K extends StudyKind>(kind: K, source: SavedSource, options: StudyOptions): Promise<StudyContentByKind[K]>;
  explain(request: ExplainRequest): Promise<FormulaExplanation>;
}

export function sourceBlocks(source: SavedSource): Anthropic.Beta.BetaContentBlockParam[] {
  const { material } = source;
  if (material.source.kind === "topic") {
    return [{ type: "text", text: `Topic: ${material.source.topic}` }];
  }
  if (source.text !== undefined) {
    return [{ type: "document", title: material.title, source: { type: "text", media_type: "text/plain", data: source.text } }];
  }
  if (source.file && material.source.kind === "file") {
    const checked = checkUpload(material.source.fileName, source.file);
    if (checked?.kind === "pdf") {
      return [
        {
          type: "document",
          title: material.title,
          source: { type: "base64", media_type: "application/pdf", data: source.file.toString("base64") },
        },
      ];
    }
    if (checked?.kind === "image") {
      return [
        {
          type: "image",
          source: {
            type: "base64",
            media_type: checked.mediaType as "image/png" | "image/jpeg" | "image/gif" | "image/webp",
            data: source.file.toString("base64"),
          },
        },
      ];
    }
    if (checked?.kind === "text") {
      return [
        {
          type: "document",
          title: material.title,
          source: { type: "text", media_type: "text/plain", data: source.file.toString("utf8") },
        },
      ];
    }
  }
  throw new Error(`Material ${material.id} has no readable source`);
}

/** What a formula explanation is asked for: the formula off the sheet, already worded for the student's language. */
export interface ExplainRequest {
  subject: SubjectId;
  language: Language;
  topic: FormulaTopic;
  formula: Formula;
}

export class ClaudeGenerator implements Generator {
  // Created on first use, so the server starts (and students can upload and
  // browse) before an API key is configured.
  private client?: Anthropic;

  async generate<K extends StudyKind>(kind: K, source: SavedSource, options: StudyOptions): Promise<StudyContentByKind[K]> {
    const { material } = source;
    // The route refuses these first; this keeps a subject-less prompt from
    // ever being sent if that check is lost.
    if (material.subject === null) throw new Error("A document without a subject has no study material");
    const content = (await this.ask(STUDY_SCHEMAS[kind], systemPrompt(material.subject, options.language), [
      ...sourceBlocks(source),
      { type: "text", text: taskPrompt(kind, options, material.source.kind !== "topic") },
    ])) as StudyContentByKind[K];
    if (kind === "quiz") return tidyQuiz(content as StudyContentByKind["quiz"]) as StudyContentByKind[K];
    // The timer follows the length the student picked, whatever Claude wrote.
    if (kind === "exam") return tidyExam(content as StudyContentByKind["exam"], options.examMinutes) as StudyContentByKind[K];
    return content;
  }

  async explain({ subject, language, topic, formula }: ExplainRequest): Promise<FormulaExplanation> {
    const content = (await this.ask(FormulaExplanationSchema, systemPrompt(subject, language), [
      { type: "text", text: explainPrompt(topic, formula) },
    ])) as FormulaExplanation;
    return tidyFormulaExplanation(content);
  }

  /**
   * One structured request to Claude. Both kinds of generation go through it,
   * so a new failure mode has one place to be handled rather than two that
   * drift apart.
   */
  private async ask(schema: z.ZodType, system: string, content: Anthropic.Beta.BetaContentBlockParam[]): Promise<unknown> {
    this.client ??= new Anthropic();

    // Streaming, because a mock exam from a long PDF can take minutes to write
    // and a plain request would hit the HTTP timeout first.
    const stream = this.client.beta.messages.stream({
      model: config.model,
      max_tokens: 64000,
      thinking: { type: "adaptive" },
      // If Opus 5 declines a request, the API retries it on the model Anthropic
      // recommends for that kind of decline instead of returning nothing.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      output_config: { format: betaZodOutputFormat(schema) },
      messages: [{ role: "user", content }],
    });

    let message;
    try {
      message = await stream.finalMessage();
    } catch (error) {
      throw toGenerationError(error);
    }

    if (message.stop_reason === "refusal") {
      throw new GenerationError("refused", 422);
    }
    if (message.stop_reason === "max_tokens") {
      throw new GenerationError("tooLong", 422);
    }
    if (!message.parsed_output) {
      throw new GenerationError("incomplete", 502);
    }
    return message.parsed_output;
  }
}

function toGenerationError(error: unknown): Error {
  if (error instanceof Anthropic.AuthenticationError) {
    return new GenerationError("badKey", 500);
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new GenerationError("rateLimited", 429);
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new GenerationError("unreadable", 422);
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new GenerationError("unreachable", 502);
  }
  if (error instanceof Anthropic.APIError) {
    return new GenerationError("claudeTrouble", 502);
  }
  // An AnthropicError that is not an APIError never reached Anthropic: the SDK
  // gave up while building the request, which in practice means no credentials.
  if (error instanceof Anthropic.AnthropicError) {
    return new GenerationError("notConnected", 503);
  }
  return error instanceof Error ? error : new Error(String(error));
}
