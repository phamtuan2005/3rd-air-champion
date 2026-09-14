import { DIFFICULTIES, EXAM_MINUTES, QUIZ_LENGTHS, type StudyKind, type StudyOptions } from "@tilearn/shared";
import { useState } from "react";
import { useLanguage } from "../i18n";

export function StudyOptionsForm({
  kind,
  initial,
  onSubmit,
  onCancel,
  submitLabel,
  cancelLabel,
}: {
  kind: StudyKind;
  initial?: StudyOptions;
  onSubmit: (options: StudyOptions) => void;
  onCancel?: () => void;
  submitLabel: string;
  cancelLabel: string;
}) {
  const { language, t } = useLanguage();
  const [options, setOptions] = useState<StudyOptions>(
    initial ?? { difficulty: "standard", questionCount: 10, examMinutes: 60, language },
  );
  const set = <K extends keyof StudyOptions>(key: K, value: StudyOptions[K]) => setOptions((o) => ({ ...o, [key]: value }));
  const asksDifficulty = kind === "quiz" || kind === "exam";

  return (
    <div className="options">
      {asksDifficulty && (
        <Choice
          label={t.options.level}
          values={DIFFICULTIES}
          value={options.difficulty}
          format={(d) => t.options.difficulty[d]}
          onChange={(d) => set("difficulty", d)}
        />
      )}
      {kind === "quiz" && (
        <Choice
          label={t.options.questions}
          values={QUIZ_LENGTHS}
          value={options.questionCount}
          format={String}
          onChange={(n) => set("questionCount", n)}
        />
      )}
      {kind === "exam" && (
        <Choice
          label={t.options.length}
          values={EXAM_MINUTES}
          value={options.examMinutes}
          format={t.options.minutes}
          onChange={(m) => set("examMinutes", m)}
        />
      )}
      <div className="actions">
        <button className="button" onClick={() => onSubmit(options)}>
          {submitLabel}
        </button>
        {onCancel && (
          <button className="button-quiet" onClick={onCancel}>
            {cancelLabel}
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
