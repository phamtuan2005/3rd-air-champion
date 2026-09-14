import {
  ACCEPTED_EXTENSIONS,
  MAX_PASTED_CHARACTERS,
  MAX_UPLOAD_BYTES,
  subjectText,
  type SubjectId,
} from "@tilearn/shared";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useLanguage } from "../i18n";
import { formatBytes } from "../labels";

type Mode = "file" | "text" | "topic";

export function AddMaterial({ subject }: { subject: SubjectId }) {
  const { language, t } = useLanguage();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("file");
  const [file, setFile] = useState<File | null>(null);
  const [tooBig, setTooBig] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const size = (bytes: number) => formatBytes(bytes, t.locale);

  // Checked here as well as on the server, so a student learns a file is too
  // big before waiting for all 30 MB of it to upload. The size is kept rather
  // than the sentence, so the message follows a switch of language.
  function pickFile(picked: File | null) {
    setError(null);
    if (picked && picked.size > MAX_UPLOAD_BYTES) {
      setTooBig(picked.size);
      setFile(null);
      return;
    }
    setTooBig(null);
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

  const modes: [Mode, string][] = [
    ["file", t.add.file],
    ["text", t.add.text],
    ["topic", t.add.topic],
  ];

  return (
    <form className="card add-material" onSubmit={submit}>
      <div className="segmented" role="tablist" aria-label={t.add.ways}>
        {modes.map(([value, label]) => (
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
                  <strong>{file.name}</strong> · {size(file.size)}
                </>
              ) : (
                <>
                  <strong>{t.add.chooseFile}</strong> — {t.add.fileKinds(size(MAX_UPLOAD_BYTES))}
                </>
              )}
            </span>
          </label>
          <p className="muted small">{t.add.officeFiles}</p>
          {tooBig !== null && <p className="notice notice-error">{t.add.fileTooBig(size(tooBig), size(MAX_UPLOAD_BYTES))}</p>}
          <TitleField
            label={t.add.titleOptional}
            value={title}
            onChange={setTitle}
            placeholder={file?.name.replace(/\.[^.]+$/, "") ?? t.add.fileTitleExample}
          />
        </>
      )}

      {mode === "text" && (
        <>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder={t.add.pastePlaceholder} />
          {text.length > MAX_PASTED_CHARACTERS && <p className="notice notice-error">{t.add.tooMuchText}</p>}
          <TitleField label={t.add.titleOptional} value={title} onChange={setTitle} placeholder={t.add.textTitlePlaceholder} />
        </>
      )}

      {mode === "topic" && (
        <>
          <input type="text" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={t.add.topicPlaceholder} maxLength={500} />
          <div className="chips">
            {subjectText(subject, language).exampleTopics.map((example) => (
              <button key={example} type="button" className="chip" onClick={() => setTopic(example)}>
                {example}
              </button>
            ))}
          </div>
        </>
      )}

      {error && <p className="notice notice-error">{error}</p>}

      <div className="actions">
        <button type="submit" className="button" disabled={!ready || busy}>
          {busy ? t.add.adding : t.add.submit}
        </button>
      </div>
    </form>
  );
}

function TitleField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="text" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={200} />
    </label>
  );
}
