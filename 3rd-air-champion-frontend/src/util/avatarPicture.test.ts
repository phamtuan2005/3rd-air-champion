import { describe, expect, it } from "vitest";
import { avatarPicture } from "./avatarPicture";
import { GUEST_AVATAR_PRESETS } from "./guestAvatars";

// Made-up surnames. What matters is the first name, which an owner has too.
const NAMESAKES = ["Cindy Example", "Anh Tuan Example", "Tuan"];

describe("a guest who shares an owner's first name", () => {
  it.each(NAMESAKES)("shows the avatar the host picked, not the owner's photo (%s)", (name) => {
    for (const { character } of GUEST_AVATAR_PRESETS.filter((p) => p.character)) {
      expect(avatarPicture({ name, character, guest: true })).toMatch(/^data:image\/svg\+xml,/);
    }
  });

  it.each(NAMESAKES)("gets a different picture for every choice in the grid (%s)", (name) => {
    const drawn = GUEST_AVATAR_PRESETS.map((p) => avatarPicture({ name, character: p.character, guest: true }));
    expect(new Set(drawn).size).toBe(GUEST_AVATAR_PRESETS.length);
  });

  it.each(NAMESAKES)("goes back to initials when Initials is picked (%s)", (name) => {
    expect(avatarPicture({ name, character: "", guest: true })).toBe("");
    expect(avatarPicture({ name, guest: true })).toBe("");
  });
});

describe("everyone else is unchanged", () => {
  it("draws any other guest the same with or without the guest mark", () => {
    const g = { name: "Pat Example", character: "black hair, beard" };
    expect(avatarPicture({ ...g, guest: true })).toBe(avatarPicture(g));
    expect(avatarPicture({ name: "Pat Example", guest: true })).toBe("");
  });

  it("keeps the owners' photos where they are on the team", () => {
    expect(avatarPicture({ name: "Cindy", character: "black hair" })).toBe("Cindy.jpg");
    expect(avatarPicture({ name: "Anh-Tuan" })).toBe("Anh-Tuan.jpg");
  });

  it("still lets an explicit photo win", () => {
    expect(avatarPicture({ name: "Pat", photo: "pat.jpg", character: "bald" })).toBe("pat.jpg");
  });
});
