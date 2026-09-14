import type { Language } from "./language.js";

export const SUBJECT_IDS = ["maths", "physics", "chemistry"] as const;
export type SubjectId = (typeof SUBJECT_IDS)[number];

export interface SubjectText {
  name: string;
  tagline: string;
  /** Offered when a student wants to learn a topic but has nothing to upload yet. */
  exampleTopics: string[];
}

export interface Subject extends SubjectText {
  id: SubjectId;
  /** The same text in German. English is the default on the object itself. */
  de: SubjectText;
}

export const SUBJECTS: Record<SubjectId, Subject> = {
  maths: {
    id: "maths",
    name: "Maths",
    tagline: "Functions, calculus, vectors, probability",
    exampleTopics: [
      "Differentiation rules and curve sketching",
      "Integration by substitution",
      "Vectors, lines and planes",
      "Binomial distribution",
    ],
    de: {
      name: "Mathematik",
      tagline: "Funktionen, Analysis, Vektoren, Stochastik",
      exampleTopics: [
        "Ableitungsregeln und Kurvendiskussion",
        "Integration durch Substitution",
        "Vektoren, Geraden und Ebenen",
        "Binomialverteilung",
      ],
    },
  },
  physics: {
    id: "physics",
    name: "Physics",
    tagline: "Mechanics, fields, waves, quantum",
    exampleTopics: [
      "Newton's laws and free-body diagrams",
      "Electric fields and capacitors",
      "Interference and diffraction",
      "The photoelectric effect",
    ],
    de: {
      name: "Physik",
      tagline: "Mechanik, Felder, Wellen, Quantenphysik",
      exampleTopics: [
        "Newtonsche Gesetze und Kräfteplan",
        "Elektrische Felder und Kondensatoren",
        "Interferenz und Beugung",
        "Der Photoeffekt",
      ],
    },
  },
  chemistry: {
    id: "chemistry",
    name: "Chemistry",
    tagline: "Reactions, equilibria, organic chemistry",
    exampleTopics: [
      "Balancing redox equations",
      "Chemical equilibrium and Le Chatelier",
      "Acids, bases and pH",
      "Organic reaction mechanisms",
    ],
    de: {
      name: "Chemie",
      tagline: "Reaktionen, Gleichgewichte, organische Chemie",
      exampleTopics: [
        "Redoxgleichungen aufstellen",
        "Chemisches Gleichgewicht und Le Chatelier",
        "Säuren, Basen und pH-Wert",
        "Organische Reaktionsmechanismen",
      ],
    },
  },
};

export function subjectText(id: SubjectId, language: Language): SubjectText {
  return language === "de" ? SUBJECTS[id].de : SUBJECTS[id];
}

export function isSubjectId(value: unknown): value is SubjectId {
  return typeof value === "string" && (SUBJECT_IDS as readonly string[]).includes(value);
}
