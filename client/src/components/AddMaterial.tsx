import {
  ACCEPTED_EXTENSIONS,
  MAX_PASTED_CHARACTERS,
  MAX_UPLOAD_BYTES,
  SUBJECTS,
  type SubjectId,
} from "@tilearn/shared";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { formatBytes } from "../labels";

type Mode = "file" | "text" | "topic";

export function AddMaterial({ subject }: { subject: SubjectId }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("file");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Checked here as well as on the server, so a student learns a file is too
  // big before waiting for all 30 MB of it to upload.
  function pickFile(picked: File | null) {
    setError(null);
    if (picked && picked.size > MAX_UPLOAD_BYTES) {
      setError(`That file is ${formatBytes(picked.size)}. Files up to ${formatBytes(MAX_UPLOAD_BYTES)} can be uploaded, so split it into chapters.`);
      setFile(null);
      return;
    }
    setFile(picked);
  }

  const ready =
    (mode === "file" && file !== null) ||
    (mode === "text" && text.trim().length > 0 && text.length <= MAX_PASTED_CHARACTERS) ||
    (mode === "topic" && topic.trim().length > 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const material =
        mode === "file"
          ? await api.addFile(subject, file!, title)
          : mode === "text"
            ? await api.addText(subject, text, title)
            : await api.addTopic(subject, topic);
      navigate(`/${subject}/${material.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="card add-material" onSubmit={submit}>
      <div className="segmented" role="tablist" aria-label="How to add material">
        {(
          [
            ["file", "Upload a file"],
            ["text", "Paste notes"],
            ["topic", "Learn a topic"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            className={mode === value ? "active" : ""}
            onClick={() => setMode(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "file" && (
        <>
          <label className="dropzone">
            <input
              type="file"
              accept={ACCEPTED_EXTENSIONS.join(",")}
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            />
            <span className="dropzone-text">
              {file ? (
                <>
                  <strong>{file.name}</strong> · {formatBytes(file.size)}
                </>
              ) : (
                <>
                  <strong>Choose a file</strong> — PDF, photo or text, up to {formatBytes(MAX_UPLOAD_BYTES)}
                </>
              )}
            </span>
          </label>
          <p className="muted small">Word or PowerPoint files? Save them as PDF first and upload that.</p>
          <TitleField value={title} onChange={setTitle} placeholder={file?.name.replace(/\.[^.]+$/, "") ?? "e.g. Worksheet 4: Kinematics"} />
        </>
      )}

      {mode === "text" && (
        <>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            placeholder="Paste lecture notes, a textbook section or your own summary."
          />
          {text.length > MAX_PASTED_CHARACTERS && (
            <p className="notice notice-error">That is more than one material can hold. Split it into chapters.</p>
          )}
          <TitleField value={title} onChange={setTitle} placeholder="Taken from the first line if left empty" />
        </>
      )}

      {mode === "topic" && (
        <>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="What do you want to learn?"
            maxLength={500}
          />
          <div className="chips">
            {SUBJECTS[subject].exampleTopics.map((t) => (
              <button key={t} type="button" className="chip" onClick={() => setTopic(t)}>
                {t}
              </button>
            ))}
          </div>
        </>
      )}

      {error && <p className="notice notice-error">{error}</p>}

      <div className="actions">
        <button type="submit" className="button" disabled={!ready || busy}>
          {busy ? "Adding…" : "Add and start revising"}
        </button>
      </div>
    </form>
  );
}

function TitleField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="field">
      <span>Title (optional)</span>
      <input type="text" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={200} />
    </label>
  );
}
