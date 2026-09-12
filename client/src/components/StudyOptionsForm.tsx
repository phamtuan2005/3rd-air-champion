import { DIFFICULTIES, EXAM_MINUTES, QUIZ_LENGTHS, type StudyKind, type StudyOptions } from "@tilearn/shared";
import { useState } from "react";

const DIFFICULTY_LABELS: Record<StudyOptions["difficulty"], string> = {
  foundation: "Getting started",
  standard: "Exam level",
  advanced: "Stretch me",
};

export function StudyOptionsForm({
  kind,
  initial,
  onSubmit,
  onCancel,
  submitLabel,
}: {
  kind: StudyKind;
  initial?: StudyOptions;
  onSubmit: (options: StudyOptions) => void;
  onCancel?: () => void;
  submitLabel: string;
}) {
  const [options, setOptions] = useState<StudyOptions>(
    initial ?? { difficulty: "standard", questionCount: 10, examMinutes: 60 },
  );
  const set = <K extends keyof StudyOptions>(key: K, value: StudyOptions[K]) => setOptions((o) => ({ ...o, [key]: value }));
  const asksDifficulty = kind === "quiz" || kind === "exam";

  return (
    <div className="options">
      {asksDifficulty && (
        <Choice
          label="Level"
          values={DIFFICULTIES}
          value={options.difficulty}
          format={(d) => DIFFICULTY_LABELS[d]}
          onChange={(d) => set("difficulty", d)}
        />
      )}
      {kind === "quiz" && (
        <Choice
          label="Questions"
          values={QUIZ_LENGTHS}
          value={options.questionCount}
          format={String}
          onChange={(n) => set("questionCount", n)}
        />
      )}
      {kind === "exam" && (
        <Choice
          label="Length"
          values={EXAM_MINUTES}
          value={options.examMinutes}
          format={(m) => `${m} min`}
          onChange={(m) => set("examMinutes", m)}
        />
      )}
      <div className="actions">
        <button className="button" onClick={() => onSubmit(options)}>
          {submitLabel}
        </button>
        {onCancel && (
          <button className="button-quiet" onClick={onCancel}>
            Keep the current one
          </button>
        )}
      </div>
    </div>
  );
}

function Choice<T extends string | number>({
  label,
  values,
  value,
  format,
  onChange,
}: {
  label: string;
  values: readonly T[];
  value: T;
  format: (v: T) => string;
  onChange: (v: T) => void;
}) {
  return (
    <div className="choice">
      <span className="choice-label">{label}</span>
      <div className="segmented">
        {values.map((v) => (
          <button key={String(v)} type="button" className={v === value ? "active" : ""} aria-pressed={v === value} onClick={() => onChange(v)}>
            {format(v)}
          </button>
        ))}
      </div>
    </div>
  );
}
