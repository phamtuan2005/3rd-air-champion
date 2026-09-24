import { SUBJECTS, type Language, type StudyKind, type StudyOptions, type SubjectId } from "@tilearn/shared";
import type { Formula, FormulaTopic } from "@tilearn/shared/formulas";

const SUBJECT_GUIDANCE: Record<SubjectId, string> = {
  maths:
    "Show the reasoning between steps, not just the steps. State the conditions a result needs (a function being continuous, a denominator not being zero) because leaving them out is where marks go. Prefer exact values; give decimals only when a question asks for them.",
  physics:
    "Carry units through every calculation and give answers to a sensible number of significant figures. Name the law or principle a step uses. Where a diagram would help, describe it in words: what is drawn, which way the arrows point, what is labelled.",
  chemistry:
    "Balance every equation, including charges in ionic and redox equations, and give state symbols where they matter. Write formulas and equations with mhchem (\\ce{...}). For mechanisms, describe electron movement step by step. Mention safety hazards when a practical is involved.",
  // The one subject whose students have finished school, so the usual "do not
  // pull in university content" rule would aim too low here: first-year degree
  // content is exactly what they are preparing for.
  engineering:
    "This student has finished school and is preparing for the first year of an engineering degree, so first-year university level is the right level, not school level. Carry units through every calculation, state every assumption a model makes (rigid body, incompressible flow, small angles, linear elasticity) and say when it stops holding. Name the law or principle each step uses. Where a free-body diagram, a circuit or a section would help, describe it in words: what is drawn, which way the arrows point, what is labelled. Say which sign convention you are using before you use it. Give answers to a sensible number of significant figures, and sanity-check the magnitude against a value a student could recognise.",
};

// The student picks the language in the app. It used to follow the language of
// the upload, but a student who switches TiLearn to German expects German notes
// even from English slides.
const LANGUAGE_GUIDANCE: Record<Language, string> = {
  en: "Write everything in English, whatever language the material is in.",
  de: "Write everything in German, whatever language the material is in, and address the student as \"du\". Follow the conventions of German schools: a decimal comma (in LaTeX 9{,}81), a centred dot for multiplication (6{,}022 \\cdot 10^{23}), U for voltage, and the German technical terms a German textbook uses.",
};

export function systemPrompt(subject: SubjectId, language: Language): string {
  return `You are a ${SUBJECTS[subject].name.toLowerCase()} tutor inside TiLearn, an app that helps secondary-school and early university students revise STEM coursework.

Students give you their own material: lecture notes, worksheets, textbook pages, or photos of handwritten notes. Sometimes they give only a topic name. You turn that into study material they can learn from.

${LANGUAGE_GUIDANCE[language]} Stay at the level of the material: do not pull in university content for a school worksheet. When the material is a photo or scan and part of it is unreadable, work from what you can read and do not invent the rest.

Everything you write must be correct. A student revising from a wrong formula or a wrong worked solution learns the mistake.

${SUBJECT_GUIDANCE[subject]}`;
}

const DIFFICULTY: Record<StudyOptions["difficulty"], string> = {
  foundation: "Aim at a student who is meeting this for the first time and needs the basics to stick.",
  standard: "Aim at a student preparing for a normal exam on this material.",
  advanced: "Aim at a strong student who wants to be stretched: multi-step problems and unfamiliar contexts.",
};

export function taskPrompt(kind: StudyKind, options: StudyOptions, hasMaterial: boolean): string {
  const from = hasMaterial ? "the material above" : "the topic above";
  switch (kind) {
    case "summary":
      return `Write a revision summary of ${from}. Cover every important idea, definition and formula, and nothing that is not needed to understand it. Include the key terms, the key formulas, and the mistakes students most often make with this content.`;
    case "overview":
      return `Give an overview of ${from} that shows how it fits together: the big picture, what a student needs to know beforehand, the topics it breaks into with the key points of each, how the topics connect, and the order to revise them in.`;
    case "quiz":
      return `Write a multiple-choice quiz of ${options.questionCount} questions on ${from}. ${DIFFICULTY[options.difficulty]} Give each question four options with exactly one correct. Make the wrong options mistakes a student could really make, not obviously silly answers. Spread the questions across the topics and vary where the correct option sits.`;
    case "exam":
      return `Write a mock exam on ${from} that takes about ${options.examMinutes} minutes. ${DIFFICULTY[options.difficulty]} Use the question styles a real exam in this subject uses: calculations, explanations, derivations, and data or graph questions where they fit. Give each question a mark scheme a student can mark their own answer against, point by point, and a full worked solution. Set duration_minutes to ${options.examMinutes}.`;
  }
}

/**
 * Explaining one formula off the hand-written sheet. The formula itself is
 * given rather than asked for: the sheet is checked by hand and is the thing a
 * student trusts, so Claude explains that exact version, including a symbol a
 * German textbook writes differently, instead of writing the form it would
 * have picked and leaving the student with two different formulas.
 */
export function explainPrompt(topic: FormulaTopic, formula: Formula): string {
  const lines = [
    `This formula is on TiLearn's formula sheet, under the topic "${topic.name}" (${topic.description}).`,
    "",
    `Name: ${formula.name}`,
    `Formula (LaTeX): ${formula.latex}`,
  ];
  if (formula.symbols) lines.push(`Symbols, as the sheet gives them: ${formula.symbols}`);
  if (formula.note) lines.push(`Note on the sheet: ${formula.note}`);
  lines.push(
    "",
    "A student has tapped this formula because knowing it is not the same as understanding it. Explain it properly: where it comes from and how it is derived step by step, what every symbol stands for and what it does to the result, what it is really saying in a situation the student could meet, when it applies and when it does not, and the mistakes people make with it.",
    "",
    "The formula above is the one the sheet shows and has been checked by hand, so explain exactly it: keep its symbols, its letters and its form even where you would have written it differently. If another form is more common, that belongs in the conditions as a remark, not in place of this one. Do not restate the formula as the whole explanation, and do not invent a derivation for something that is a definition — say it is one.",
    "",
    "Stay at the level of the sheet: this is the formula sheet a student revises from, not a research paper.",
  );
  return lines.join("\n");
}
