import path from "node:path";
import { MAX_PASTED_CHARACTERS, MAX_UPLOAD_BYTES } from "@tilearn/shared";

export const config = {
  port: Number(process.env.PORT) || 3001,
  dataDir: process.env.TILEARN_DATA_DIR || path.resolve("data"),
  maxUploadBytes: MAX_UPLOAD_BYTES,
  maxPastedCharacters: MAX_PASTED_CHARACTERS,
  model: "claude-opus-5",
};
