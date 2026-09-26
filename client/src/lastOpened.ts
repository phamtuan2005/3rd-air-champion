import { isStudyKind, type Material, type StudyKind, type SubjectMaterial } from "@tilearn/shared";

// The material and tab a student had open last, so the home page can take them
// straight back. Kept in this browser, like the language choice: there are no
// accounts yet, so there is nowhere else it could belong to one student.
const STORAGE_KEY = "tilearn.lastOpened";

export interface Opened {
  id: string;
  kind: StudyKind;
}

export function rememberOpened(opened: Opened): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(opened));
  } catch {
    // Storage can be blocked; home then offers the newest material instead.
  }
}

export function readOpened(): Opened | null {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<Opened> | null;
    if (value && typeof value.id === "string" && isStudyKind(value.kind)) return { id: value.id, kind: value.kind };
  } catch {
    // Blocked storage or a value written by an older version: nothing to resume.
  }
  return null;
}

export interface ContinueWith {
  material: SubjectMaterial;
  kind: StudyKind;
  /** True when this is where the student left off, false when it is only the newest. */
  resumed: boolean;
}

/**
 * What the Continue card offers: the material opened last on this device, or
 * the newest one. The remembered id is checked against the materials that
 * exist, because a material deleted since would leave the card pointing at a
 * page that is gone.
 */
export function continueWith(materials: SubjectMaterial[], opened: Opened | null): ContinueWith | null {
  const resumed = opened ? materials.find((m) => m.id === opened.id) : undefined;
  if (resumed && opened) return { material: resumed, kind: opened.kind, resumed: true };
  const newest = newestFirst(materials)[0];
  return newest ? { material: newest, kind: "summary", resumed: false } : null;
}

export function newestFirst<M extends Material>(materials: M[]): M[] {
  return [...materials].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
