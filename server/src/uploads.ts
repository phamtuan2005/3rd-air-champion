import path from "node:path";
import { UPLOAD_TYPES } from "@tilearn/shared";

export type UploadKind = "pdf" | "image" | "text";

export interface CheckedUpload {
  mediaType: string;
  kind: UploadKind;
  extension: string;
}

/**
 * Decides what an upload is from its name and its first bytes, never from the
 * browser's content-type, which is whatever the browser guessed.
 */
export function checkUpload(fileName: string, bytes: Buffer): CheckedUpload | null {
  const extension = path.extname(fileName).toLowerCase();
  const mediaType = UPLOAD_TYPES[extension];
  if (!mediaType) return null;

  if (mediaType === "application/pdf") {
    return bytes.subarray(0, 5).toString("latin1") === "%PDF-" ? { mediaType, kind: "pdf", extension } : null;
  }
  if (mediaType.startsWith("image/")) {
    return looksLikeImage(bytes, mediaType) ? { mediaType, kind: "image", extension } : null;
  }
  // A text file with NUL bytes is a binary file with a .txt name.
  return bytes.includes(0) ? null : { mediaType, kind: "text", extension };
}

function looksLikeImage(bytes: Buffer, mediaType: string): boolean {
  const hex = bytes.subarray(0, 12).toString("hex");
  switch (mediaType) {
    case "image/png":
      return hex.startsWith("89504e47");
    case "image/jpeg":
      return hex.startsWith("ffd8ff");
    case "image/gif":
      return hex.startsWith("47494638");
    case "image/webp":
      return hex.startsWith("52494646") && hex.slice(16, 24) === "57454250";
    default:
      return false;
  }
}
