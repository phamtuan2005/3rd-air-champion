import type { TableBoard } from "@tilearn/shared";
import { BetweenHorizontalEnd, BetweenVerticalEnd, Columns3, Rows3 } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { Rich } from "../components/Rich";
import { useLanguage } from "../i18n";
import { ICON_STROKE } from "../icons";
import { nextCell, parseTable, pasteInto, withCell, withColumn, withRow, withoutColumn, withoutRow, type Cell } from "./table";

interface Props {
  board: TableBoard;
  update: (change: (board: TableBoard) => TableBoard, key?: string | null) => void;
}

/**
 * A table the student fills in: definitions side by side, a comparison, a
 * results table from a practical. Click a cell to write in it; Tab moves on
 * and adds a row after the last cell. Cells take maths like everywhere else.
 */
export function TableBoardView({ board, update }: Props) {
  const { t } = useLanguage();
  const [editing, setEditing] = useState<Cell | null>(null);
  // The cell the row and column buttons act on: the one being edited, or the
  // one last clicked.
  const [current, setCurrent] = useState<Cell>({ row: 0, column: 0 });
  const { rows } = board;
  const at = { row: Math.min(current.row, rows.length - 1), column: Math.min(current.column, rows[0].length - 1) };

  function open(cell: Cell) {
    setCurrent(cell);
    setEditing(cell);
  }

  function setRows(change: (rows: string[][]) => string[][], key: string | null = null) {
    update((b) => ({ ...b, rows: change(b.rows) }), key);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>, cell: Cell) {
    if (event.key === "Tab") {
      event.preventDefault();
      const next = nextCell(rows, cell, event.shiftKey);
      if (next) open(next);
      else {
        setRows((r) => withRow(r, r.length));
        open({ row: rows.length, column: 0 });
      }
    } else if (event.key === "Enter" && !event.shiftKey) {
      // Down a row, like a spreadsheet; Shift+Enter for a new line in the cell.
      event.preventDefault();
      if (cell.row + 1 < rows.length) open({ row: cell.row + 1, column: cell.column });
      else setEditing(null);
    } else if (event.key === "Escape") {
      setEditing(null);
    }
  }

  // Cells copied from Excel, Google Sheets or a Word table arrive as lines of
  // tab-separated text. Pasted into one cell, that was a wall of text in a
  // single box; spread over the cells instead, like a spreadsheet does. Text
  // without a tab is ordinary writing and goes into the cell as it is.
  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>, cell: Cell) {
    const text = event.clipboardData.getData("text/plain");
    if (!text.includes("\t")) return;
    event.preventDefault();
    setRows((r) => pasteInto(r, cell, parseTable(text)));
    setEditing(null);
  }

  const buttons = [
    { label: t.workspace.addRow, Icon: BetweenHorizontalEnd, run: () => setRows((r) => withRow(r, at.row + 1)) },
    { label: t.workspace.addColumn, Icon: BetweenVerticalEnd, run: () => setRows((r) => withColumn(r, at.column + 1)) },
    { label: t.workspace.deleteRow, Icon: Rows3, run: () => setRows((r) => withoutRow(r, at.row)), off: rows.length <= 1 },
    { label: t.workspace.deleteColumn, Icon: Columns3, run: () => setRows((r) => withoutColumn(r, at.column)), off: rows[0].length <= 1 },
  ];

  return (
    <div className="table-board">
      <div className="table-tools">
        {buttons.map(({ label, Icon, run, off }) => (
          <button key={label} type="button" className="button-quiet small-button" disabled={off} onClick={run}>
            <Icon size={16} strokeWidth={ICON_STROKE} aria-hidden />
            {label}
          </button>
        ))}
        <label className="table-header-toggle small">
          <input type="checkbox" checked={board.header} onChange={(e) => update((b) => ({ ...b, header: e.target.checked }))} />
          {t.workspace.headerRow}
        </label>
      </div>
      <div className="table-scroll">
        <table className="board-table">
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className={board.header && r === 0 ? "table-head" : undefined}>
                {row.map((text, c) => {
                  const cell = { row: r, column: c };
                  const isEditing = editing?.row === r && editing.column === c;
                  const Tag = board.header && r === 0 ? "th" : "td";
                  return (
                    <Tag
                      key={c}
                      className={at.row === r && at.column === c ? "current" : undefined}
                      onClick={() => !isEditing && open(cell)}
                    >
                      {isEditing ? (
                        <CellEditor
                          text={text}
                          label={t.workspace.cellLabel(r + 1, c + 1)}
                          onChange={(value) => setRows((all) => withCell(all, cell, value), `cell-${board.id}-${r}-${c}`)}
                          onKeyDown={(e) => onKeyDown(e, cell)}
                          onPaste={(e) => onPaste(e, cell)}
                          onDone={() => setEditing((e) => (e?.row === r && e.column === c ? null : e))}
                        />
                      ) : text ? (
                        <Rich>{text}</Rich>
                      ) : (
                        <span className="table-empty" aria-label={t.workspace.cellLabel(r + 1, c + 1)} />
                      )}
                    </Tag>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small table-help">{t.workspace.tableHelp}</p>
    </div>
  );
}

function CellEditor({
  text,
  label,
  onChange,
  onKeyDown,
  onPaste,
  onDone,
}: {
  text: string;
  label: string;
  onChange: (text: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
  onDone: () => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    box.current!.focus();
  }, []);
  // Grows with what is typed, so the row is as tall as it will be.
  useLayoutEffect(() => {
    const el = box.current!;
    el.style.height = "0";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);
  return (
    <textarea
      ref={box}
      className="cell-editor"
      value={text}
      rows={1}
      maxLength={2000}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onBlur={onDone}
    />
  );
}
