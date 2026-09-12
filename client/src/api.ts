import type { Material, StudyItem, StudyKind, StudyOptions, SubjectId } from "@tilearn/shared";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    throw new Error("TiLearn's server is not reachable. Check that it is running, then try again.");
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error ?? "Something went wrong. Try again.", res.status);
  return body as T;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const api = {
  materials: (subject: SubjectId) => call<{ materials: Material[] }>(`/materials?subject=${subject}`).then((r) => r.materials),

  material: (id: string) => call<{ material: Material }>(`/materials/${id}`).then((r) => r.material),

  addFile(subject: SubjectId, file: File, title: string) {
    const form = new FormData();
    form.set("subject", subject);
    form.set("title", title);
    form.set("file", file);
    return call<{ material: Material }>("/materials", { method: "POST", body: form }).then((r) => r.material);
  },

  addText: (subject: SubjectId, text: string, title: string) =>
    call<{ material: Material }>("/materials", json({ subject, text, title })).then((r) => r.material),

  addTopic: (subject: SubjectId, topic: string) =>
    call<{ material: Material }>("/materials", json({ subject, topic })).then((r) => r.material),

  deleteMaterial: (id: string) => call<void>(`/materials/${id}`, { method: "DELETE" }),

  fileUrl: (id: string) => `/api/materials/${id}/file`,

  study: <K extends StudyKind>(id: string, kind: K) =>
    call<{ item: StudyItem<K> | null }>(`/materials/${id}/study/${kind}`).then((r) => r.item),

  generate: <K extends StudyKind>(id: string, kind: K, options: StudyOptions) =>
    call<{ item: StudyItem<K>; material: Material }>(`/materials/${id}/study/${kind}`, json(options)),
};
