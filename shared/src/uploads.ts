// What Claude can read directly. Word and PowerPoint files are not here because
// Claude cannot open them; students export those to PDF first.
export const UPLOAD_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".txt": "text/plain",
  ".md": "text/plain",
};

export const ACCEPTED_EXTENSIONS = Object.keys(UPLOAD_TYPES);

// Claude accepts requests up to 32 MB, and a file grows by a third when it is
// base64-encoded to send, so 20 MB leaves room for the prompt around it.
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export const MAX_PASTED_CHARACTERS = 400_000;
