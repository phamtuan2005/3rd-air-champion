import type { Language } from "./language.js";

// Engineering comes last: it is the bridging subject, for someone who has
// finished school and is starting a degree, so it reads as the step after the
// other three rather than as a fourth school subject.
export const SUBJECT_IDS = ["maths", "physics", "chemistry", "engineering"] as const;
export type SubjectId = (typeof SUBJECT_IDS)[number];

export interface SubjectText {
  name: string;
  /** The topics, as a list to scan. Sits right under the name. */
  tagline: string;
  /**
   * One sentence saying what the subject is and what it covers, for a student
   * deciding which tile to press. The tagline is the quick scan; this is the
   * answer to "what would I actually get in here".
   */
  description: string;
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
    description: "The school maths course end to end, from rearranging and graphing through calculus and vectors to probability and statistics.",
    exampleTopics: [
      "Differentiation rules and curve sketching",
      "Integration by substitution",
      "Vectors, lines and planes",
      "Binomial distribution",
    ],
    de: {
      name: "Mathematik",
      tagline: "Funktionen, Analysis, Vektoren, Stochastik",
      description: "Der Schulstoff Mathe von vorne bis hinten: Umformen und Graphen, dann Analysis, Vektoren und Stochastik.",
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
    description: "How the physical world behaves, from forces and energy through electricity, fields and waves to quantum and the nucleus.",
    exampleTopics: [
      "Newton's laws and free-body diagrams",
      "Electric fields and capacitors",
      "Interference and diffraction",
      "The photoelectric effect",
    ],
    de: {
      name: "Physik",
      tagline: "Mechanik, Felder, Wellen, Quantenphysik",
      description: "Wie sich die Welt physikalisch verhält: von Kräften und Energie über Elektrizität, Felder und Wellen bis zu Quanten und Atomkern.",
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
    description: "What substances are made of and how they react, from bonding and equilibria to acids, redox and organic mechanisms.",
    exampleTopics: [
      "Balancing redox equations",
      "Chemical equilibrium and Le Chatelier",
      "Acids, bases and pH",
      "Organic reaction mechanisms",
    ],
    de: {
      name: "Chemie",
      tagline: "Reaktionen, Gleichgewichte, organische Chemie",
      description: "Woraus Stoffe bestehen und wie sie reagieren: Bindung, Gleichgewichte, Säuren, Redox und organische Mechanismen.",
      exampleTopics: [
        "Redoxgleichungen aufstellen",
        "Chemisches Gleichgewicht und Le Chatelier",
        "Säuren, Basen und pH-Wert",
        "Organische Reaktionsmechanismen",
      ],
    },
  },
  engineering: {
    id: "engineering",
    name: "Engineering Fundamentals",
    tagline: "Statics, materials, fluids, circuits, engineering maths",
    description: "The bridge from school to an engineering degree: the maths school leaves out, plus statics, materials, fluids, thermodynamics and circuits.",
    exampleTopics: [
      "Free-body diagrams and equilibrium",
      "Stress, strain and Young's modulus",
      "Complex numbers for AC circuits",
      "Second-order differential equations and damping",
    ],
    de: {
      name: "Ingenieurgrundlagen",
      tagline: "Statik, Werkstoffe, Strömung, Schaltungen, Ingenieurmathematik",
      description:
        "Die Brücke von der Schule ins Ingenieurstudium: die Mathe, die in der Schule fehlt, dazu Statik, Werkstoffe, Strömung, Thermodynamik und Schaltungen.",
      exampleTopics: [
        "Freikörperbilder und Gleichgewicht",
        "Spannung, Dehnung und Elastizitätsmodul",
        "Komplexe Zahlen für Wechselstrom",
        "Differentialgleichungen zweiter Ordnung und Dämpfung",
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
