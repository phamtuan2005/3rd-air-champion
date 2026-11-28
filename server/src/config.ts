import path from "node:path";
import { MAX_PASTED_CHARACTERS, MAX_UPLOAD_BYTES } from "@tilearn/shared";

export const config = {
  port: Number(process.env.PORT) || 3001,
  // This computer only, unless told otherwise. There are no accounts yet, so
  // anyone who can reach the port can read and delete every material and spend
  // the API key on generations; listening on every interface (the old default)
  // handed that to everybody on the same wifi. Set TILEARN_HOST=0.0.0.0 only
  // on a network you trust.
  host: process.env.TILEARN_HOST || "127.0.0.1",
  dataDir: process.env.TILEARN_DATA_DIR || path.resolve("data"),
  maxUploadBytes: MAX_UPLOAD_BYTES,
  maxPastedCharacters: MAX_PASTED_CHARACTERS,
  // Pasted notes arrive as JSON (or as a multipart field), where a character
  // can take up to 4 bytes: a backslash doubles when escaped and symbols are
  // 2-3 bytes of UTF-8. Heavy LaTeX near the character limit ran past the old
  // 1 MB body limit and was turned away before the limit was ever checked.
  maxPastedBytes: MAX_PASTED_CHARACTERS * 4 + 64 * 1024,
  // Big enough for every page of a long PDF inked by hand; see WorkspaceSchema
  // for the per-part limits.
  maxWorkspaceBytes: 8 * 1024 * 1024,
  model: "claude-opus-5",
};
