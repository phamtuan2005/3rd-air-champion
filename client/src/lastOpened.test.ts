import type { SubjectMaterial } from "@tilearn/shared";
import { describe, expect, it } from "vitest";
import { continueWith, newestFirst } from "./lastOpened";

const material = (id: string, createdAt: string): SubjectMaterial => ({
  id,
  subject: "physics",
  title: id,
  source: { kind: "topic", topic: id },
  createdAt,
  study: {},
});
const older = material("older", "2026-09-10T08:00:00.000Z");
const newer = material("newer", "2026-09-12T08:00:00.000Z");

describe("continueWith", () => {
  it("goes back to the material and tab opened last", () => {
    expect(continueWith([newer, older], { id: "older", kind: "quiz" })).toEqual({ material: older, kind: "quiz", resumed: true });
  });

  it("offers the newest material when nothing was opened on this device", () => {
    expect(continueWith([older, newer], null)).toEqual({ material: newer, kind: "summary", resumed: false });
  });

  it("does not point at a material deleted since it was opened", () => {
    expect(continueWith([older], { id: "gone", kind: "exam" })).toEqual({ material: older, kind: "summary", resumed: false });
  });

  it("offers nothing before the first material is added", () => {
    expect(continueWith([], { id: "gone", kind: "exam" })).toBeNull();
  });
});

describe("newestFirst", () => {
  it("sorts without changing the list it was given", () => {
    const list = [older, newer];
    expect(newestFirst(list)).toEqual([newer, older]);
    expect(list).toEqual([older, newer]);
  });
});
