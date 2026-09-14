export const LANGUAGES = ["en", "de"] as const;
export type Language = (typeof LANGUAGES)[number];

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

/** The header the client sends so the server answers in the student's language. */
export const LANGUAGE_HEADER = "x-tilearn-language";
