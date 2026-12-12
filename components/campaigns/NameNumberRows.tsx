"use client";

/**
 * Typed numbers for a campaign as rows: a Phone number box plus one box per column the page asks for - a call
 * campaign's {name}, or each {{1}}, {{2}} of the chosen WhatsApp template - so what each person gets is filled in
 * beside their number, for any business, not a format to remember. Pasting several lines into any box fills the rows
 * (a line's number is found wherever it sits; the rest of the line, split on commas or tabs, fills the other boxes).
 */

export type NumberRow = {
  number: string;
  cells: string[];
  /** Every column of an uploaded list for this number, by header - said where the text has {Header}. */
  fields?: Record<string, string>;
};

export const MAX_ROWS = 200;
const NUMBER = /\+?\d[\d\s-]{8,}\d/;

export const emptyRow = (columns: number): NumberRow => ({ number: "", cells: Array(columns).fill("") });

function splitLine(line: string, columns: number): NumberRow {
  const text = line.trim();
  const match = text.match(NUMBER);
  if (!match || match.index === undefined) return { number: text, cells: Array(columns).fill("") };
  const rest = (text.slice(0, match.index) + "\t" + text.slice(match.index + match[0].length))
    .split(/[\t,;|]+/)
    .map((p) => p.trim().replace(/\s+/g, " "))
    .filter(Boolean);
  const cells = Array.from({ length: columns }, (_, i) => rest[i] || "");
  if (columns > 0 && rest.length > columns) cells[columns - 1] = rest.slice(columns - 1).join(", ");
  return { number: match[0].trim(), cells };
}

export function rowsFromText(text: string, columns: number): NumberRow[] {
  return text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => splitLine(l, columns));
}

/** The filled rows only - a row with no number is a blank still being typed. */
export const filledRows = (rows: NumberRow[]) => rows.filter((r) => r.number.trim());

export default function NameNumberRows({
  rows,
  onChange,
  columns,
  focusClass = "focus:border-brass",
}: {
  rows: NumberRow[];
  onChange: (rows: NumberRow[]) => void;
  /** Labels of the boxes beside the number, e.g. ["Name - said as {name}"] or ["{{1}}", "{{2}}"]. */
  columns: string[];
  focusClass?: string;
}) {
  const width = columns.length;
  // Always one cell per column, even after the template (and so its columns) changed.
  const shown: NumberRow[] = (rows.length ? rows : [emptyRow(width)]).map((r) => ({
    ...r,
    cells: Array.from({ length: width }, (_, i) => r.cells[i] || ""),
  }));

  const update = (next: NumberRow[]) => onChange(next.slice(0, MAX_ROWS));

  const pasteAt = (index: number, text: string) => {
    update([...shown.slice(0, index), ...rowsFromText(text, width), ...shown.slice(index + 1)]);
  };

  const onPaste = (index: number) => (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (text.includes("\n")) {
      e.preventDefault();
      pasteAt(index, text);
    }
  };

  const input = `px-3 py-1.5 rounded-lg bg-black/40 border border-white/[0.12] text-xs text-white focus:outline-none ${focusClass}`;
  const grid = { gridTemplateColumns: `minmax(0,1.2fr) ${"minmax(0,1fr) ".repeat(width)}auto` };

  return (
    <div className="space-y-1.5">
      <div className="grid gap-2 text-[10px] font-mono uppercase text-os-text-dim" style={grid}>
        <span>Phone number</span>
        {columns.map((label) => (
          <span key={label} className="truncate normal-case">{label}</span>
        ))}
        <span className="w-5" />
      </div>
      {shown.map((row, i) => (
        <div key={i} className="grid gap-2 items-center" style={grid}>
          <input
            value={row.number}
            onChange={(e) => update(shown.map((r, idx) => (idx === i ? { ...r, number: e.target.value } : r)))}
            onPaste={onPaste(i)}
            inputMode="tel"
            placeholder="+91 98765 43210"
            className={`${input} font-mono`}
          />
          {row.cells.map((cell, c) => (
            <input
              key={c}
              value={cell}
              onChange={(e) =>
                update(
                  shown.map((r, idx) =>
                    idx === i ? { ...r, cells: r.cells.map((v, k) => (k === c ? e.target.value : v)) } : r,
                  ),
                )
              }
              onPaste={onPaste(i)}
              className={input}
            />
          ))}
          <button
            type="button"
            onClick={() => update(shown.filter((_, idx) => idx !== i))}
            className="w-5 text-os-text-dim hover:text-white text-sm"
            aria-label="Remove this number"
          >
            ×
          </button>
        </div>
      ))}
      <div className="flex items-center justify-between">
        <button
          type="button"
          disabled={shown.length >= MAX_ROWS}
          onClick={() => update([...shown, emptyRow(width)])}
          className="text-[11px] text-brass-bright hover:underline disabled:opacity-40"
        >
          + Add another number
        </button>
        <span className="text-[10px] text-os-text-dim">
          {filledRows(shown).length} of {MAX_ROWS}
        </span>
      </div>
    </div>
  );
}
