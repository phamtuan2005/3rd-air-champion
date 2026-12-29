import { generateAvatar } from "./avatarGen";

// The owner photos already shipped in the app — used automatically for these
// two, so they need no setup.
export const builtInPhoto = (name: string) => {
  const n = name.trim().toLowerCase();
  if (n.startsWith("anh-tuan") || n.startsWith("anh tuan") || n === "tuan") return "Anh-Tuan.jpg";
  if (n.startsWith("cindy")) return "Cindy.jpg";
  return "";
};

export interface AvatarPictureInput {
  name: string;
  photo?: string; // explicit image (owner jpg / data URL) — wins over everything
  character?: string; // note the illustrated avatar is generated from
  // A guest, not somebody on the team. The owner photos go by first name
  // alone, so a guest who shares an owner's first name was given the owner's
  // face everywhere, and since a photo beats the drawn avatar, every choice in
  // Manage guest was that same photo and no pick ever showed (host,
  // 2026-12-29: "The avatar i cannot change").
  guest?: boolean;
}

// The image for one person, or "" for the coloured initials.
export const avatarPicture = ({ name, photo, character, guest }: AvatarPictureInput): string => {
  const resolved = photo || (guest ? "" : builtInPhoto(name));
  if (resolved) return resolved;
  return character ? generateAvatar(name, character) : "";
};
