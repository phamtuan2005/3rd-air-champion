import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  STUDY_SCHEMAS,
  tidyExam,
  tidyQuiz,
  type StudyContentByKind,
  type StudyKind,
  type StudyOptions,
} from "@tilearn/shared";
import { config } from "./config.js";
import { systemPrompt, taskPrompt } from "./prompts.js";
import type { SavedSource } from "./store.js";
import { checkUpload } from "./uploads.js";

/** A failure worth showing the student, as opposed to a bug. */
export class GenerationError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface Generator {
  generate<K extends StudyKind>(kind: K, source: SavedSource, options: StudyOptions): Promise<StudyContentByKind[K]>;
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

export class ClaudeGenerator implements Generator {
  // Created on first use, so the server starts (and students can upload and
  // browse) before an API key is configured.
  private client?: Anthropic;

  async generate<K extends StudyKind>(kind: K, source: SavedSource, options: StudyOptions): Promise<StudyContentByKind[K]> {
    const { material } = source;
    const schema = STUDY_SCHEMAS[kind];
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
      system: systemPrompt(material.subject),
      output_config: { format: betaZodOutputFormat(schema) },
      messages: [
        {
          role: "user",
          content: [
            ...sourceBlocks(source),
            { type: "text", text: taskPrompt(kind, options, material.source.kind !== "topic") },
          ],
        },
      ],
    });

    let message;
    try {
      message = await stream.finalMessage();
    } catch (error) {
      throw toGenerationError(error);
    }

    if (message.stop_reason === "refusal") {
      throw new GenerationError(
        "TiLearn could not make study material from this upload. Try a different file, or a topic name instead.",
        422,
      );
    }
    if (message.stop_reason === "max_tokens") {
      throw new GenerationError(
        "This material is too long to cover in one go. Split it into chapters and upload them separately.",
        422,
      );
    }
    if (!message.parsed_output) {
      throw new GenerationError("The answer came back incomplete. Try again.", 502);
    }

    const content = message.parsed_output as StudyContentByKind[K];
    if (kind === "quiz") return tidyQuiz(content as StudyContentByKind["quiz"]) as StudyContentByKind[K];
    if (kind === "exam") return tidyExam(content as StudyContentByKind["exam"]) as StudyContentByKind[K];
    return content;
  }
}

function toGenerationError(error: unknown): Error {
  if (error instanceof Anthropic.AuthenticationError) {
    return new GenerationError("The server's Claude API key is missing or wrong. Set ANTHROPIC_API_KEY in server/.env.", 500);
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new GenerationError("Too many requests right now. Try again in a minute.", 429);
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new GenerationError("Claude could not read this material. PDFs over 600 pages and damaged files are the usual cause.", 422);
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new GenerationError("The server could not reach Claude. Check the internet connection and try again.", 502);
  }
  if (error instanceof Anthropic.APIError) {
    return new GenerationError("Claude is having trouble right now. Try again in a few minutes.", 502);
  }
  // An AnthropicError that is not an APIError never reached Anthropic: the SDK
  // gave up while building the request, which in practice means no credentials.
  if (error instanceof Anthropic.AnthropicError) {
    return new GenerationError(
      "TiLearn is not connected to Claude yet, so it cannot write study material. Whoever runs the server needs to set ANTHROPIC_API_KEY in server/.env and restart it.",
      503,
    );
  }
  return error instanceof Error ? error : new Error(String(error));
}
