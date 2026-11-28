import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Rich } from "../components/Rich";
import { useLanguage } from "../i18n";
import { SNIPPETS, SNIPPET_GROUPS, insertSnippet, type Snippet, type SnippetGroup } from "./mathInput";

interface Props {
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  label: string;
}

/**
 * Writing with maths in it, for students who do not know LaTeX: a row of
 * buttons for fractions, roots, Greek letters, chemical equations and units,
 * the text itself, and underneath it how it will look.
 */
export function MathEditor({ value, onChange, onKeyDown, label }: Props) {
  const { t } = useLanguage();
  const box = useRef<HTMLTextAreaElement>(null);
  // Where to put the cursor once React has drawn the new text.
  const pendingCursor = useRef<number | null>(null);

  useLayoutEffect(() => {
    box.current!.focus();
  }, []);

  useLayoutEffect(() => {
    const el = box.current!;
    if (pendingCursor.current !== null) {
      el.focus();
      el.setSelectionRange(pendingCursor.current, pendingCursor.current);
      pendingCursor.current = null;
    }
    // Grows with what is typed, up to a point.
    el.style.height = "0";
    el.style.height = `${Math.min(220, el.scrollHeight)}px`;
  }, [value]);

  function insert(snippet: Snippet) {
    const el = box.current!;
    const { text, cursor } = insertSnippet(value, el.selectionStart, el.selectionEnd, snippet);
    pendingCursor.current = cursor;
    onChange(text);
  }

  return (
    <div className="math-editor">
      <MathPalette onInsert={insert} />
      <textarea
        ref={box}
        className="math-input"
        value={value}
        rows={2}
        maxLength={4000}
        spellCheck
        placeholder={t.math.placeholder}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {value.trim() && (
        <div className="math-preview" aria-label={t.math.preview}>
          <span className="small muted">{t.math.preview}</span>
          <Rich>{value}</Rich>
        </div>
      )}
    </div>
  );
}

/**
 * The buttons on their own: tabs for maths, Greek, chemistry, physics and
 * text, and a row of keys for the tab that is open. Shared by the text box
 * and the cells of a table on the page, so both offer the same symbols.
 * Pressing a key never takes the cursor out of the box being written in.
 */
export function MathPalette({ onInsert }: { onInsert: (snippet: Snippet) => void }) {
  const { t } = useLanguage();
  const [group, setGroup] = useState<SnippetGroup>("maths");
  const names = t.math.names as Record<string, string>;

  return (
    <>
      <div className="math-tabs" role="tablist" aria-label={t.math.palette}>
        {SNIPPET_GROUPS.map((g) => (
          <button
            key={g}
            type="button"
            role="tab"
            aria-selected={group === g}
            className={group === g ? "active" : ""}
            // Keeps the text box's cursor where it was.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setGroup(g)}
          >
            {t.math.tabs[g]}
          </button>
        ))}
      </div>
      <div className="math-keys" role="tabpanel">
        {SNIPPETS[group].map((snippet) => {
          // Greek letters are named by their LaTeX name, which is the letter's
          // name in both languages.
          const name = names[snippet.id] ?? snippet.id;
          return (
            <button
              key={snippet.id}
              type="button"
              className={`math-key${snippet.id === "bold" ? " bold" : snippet.id === "italic" ? " italic" : ""}`}
              title={name}
              aria-label={name}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInsert(snippet)}
            >
              {snippet.label}
            </button>
          );
        })}
      </div>
    </>
  );
}
