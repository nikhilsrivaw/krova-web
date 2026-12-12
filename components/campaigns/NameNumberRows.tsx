"use client";

import { useEffect, useState } from "react";

/**
 * Typed numbers for a campaign as rows of Name | Phone number - so who each number is for is obvious, not a format
 * to remember. Emits the same text the pages already send ("Rahul, 98765 43210" per line, or a bare number), so the
 * server side is unchanged. Pasting several lines into any box splits them into rows.
 */

type Row = { name: string; number: string };

const MAX_ROWS = 200;
const NUMBER = /\+?\d[\d\s-]{8,}\d/;

function splitLine(line: string): Row {
  const text = line.trim();
  const match = text.match(NUMBER);
  if (!match || match.index === undefined) return { name: "", number: text };
  const name = (text.slice(0, match.index) + " " + text.slice(match.index + match[0].length))
    .replace(/^[\s,;:|-]+|[\s,;:|-]+$/g, "")
    .replace(/\s+/g, " ");
  return { name, number: match[0].trim() };
}

function toRows(text: string): Row[] {
  const rows = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map(splitLine);
  return rows.length ? rows : [{ name: "", number: "" }];
}

function toText(rows: Row[]): string {
  return rows
    .filter((r) => r.number.trim())
    .map((r) => (r.name.trim() ? `${r.name.trim()}, ${r.number.trim()}` : r.number.trim()))
    .join("\n");
}

export default function NameNumberRows({
  value,
  onChange,
  nameLabel = "Name (said in the message)",
  focusClass = "focus:border-brass",
}: {
  value: string;
  onChange: (text: string) => void;
  nameLabel?: string;
  focusClass?: string;
}) {
  const [rows, setRows] = useState<Row[]>(() => toRows(value));

  useEffect(() => {
    // The page cleared the list (after a launch): start again from one empty row.
    if (!value.trim()) setRows((current) => (toText(current) ? [{ name: "", number: "" }] : current));
  }, [value]);

  const update = (next: Row[]) => {
    const capped = next.slice(0, MAX_ROWS);
    setRows(capped.length ? capped : [{ name: "", number: "" }]);
    onChange(toText(capped));
  };

  const setCell = (index: number, key: keyof Row, text: string) => {
    if (text.includes("\n")) {
      // A pasted list: every line becomes its own row, in place of this one.
      const pasted = toRows(text);
      update([...rows.slice(0, index), ...pasted, ...rows.slice(index + 1)]);
      return;
    }
    update(rows.map((r, i) => (i === index ? { ...r, [key]: text } : r)));
  };

  const input = `px-3 py-1.5 rounded-lg bg-black/40 border border-white/[0.12] text-xs text-white focus:outline-none ${focusClass}`;
  const filled = rows.filter((r) => r.number.trim()).length;

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-[1fr_1fr_auto] gap-2 text-[10px] font-mono uppercase text-os-text-dim">
        <span>{nameLabel}</span>
        <span>Phone number</span>
        <span className="w-5" />
      </div>
      {rows.map((row, i) => (
        <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
          <input
            value={row.name}
            onChange={(e) => setCell(i, "name", e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text");
              if (text.includes("\n")) {
                e.preventDefault();
                setCell(i, "name", text);
              }
            }}
            placeholder="e.g. Rahul"
            className={input}
          />
          <input
            value={row.number}
            onChange={(e) => setCell(i, "number", e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text");
              if (text.includes("\n")) {
                e.preventDefault();
                setCell(i, "number", text);
              }
            }}
            inputMode="tel"
            placeholder="+91 98765 43210"
            className={`${input} font-mono`}
          />
          <button
            type="button"
            onClick={() => update(rows.filter((_, idx) => idx !== i))}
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
          disabled={rows.length >= MAX_ROWS}
          onClick={() => update([...rows, { name: "", number: "" }])}
          className="text-[11px] text-brass-bright hover:underline disabled:opacity-40"
        >
          + Add another number
        </button>
        <span className="text-[10px] text-os-text-dim">{filled} of {MAX_ROWS}</span>
      </div>
    </div>
  );
}
