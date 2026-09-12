export const SUBJECT_IDS = ["maths", "physics", "chemistry"] as const;
export type SubjectId = (typeof SUBJECT_IDS)[number];

export interface Subject {
  id: SubjectId;
  name: string;
  tagline: string;
  /** Offered when a student wants to learn a topic but has nothing to upload yet. */
  exampleTopics: string[];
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
  },
};

export function isSubjectId(value: unknown): value is SubjectId {
  return typeof value === "string" && (SUBJECT_IDS as readonly string[]).includes(value);
}
