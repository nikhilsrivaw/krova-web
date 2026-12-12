"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileUp } from "lucide-react";
import { contactFiles, type ContactFileResult } from "@/lib/api";
import type { NumberRow } from "@/components/campaigns/NameNumberRows";

/**
 * "Upload a list" for any campaign: a CSV, Excel or Google Sheets export. The server finds the phone column (the
 * owner can pick another) and keeps every other column by its header; this fills the page's rows from it - each box
 * beside the number (a call's {name}, a template's {{1}}) takes the column the owner picks, and every column stays
 * on the row as a field the message or questions can say as {Header}. Nothing is sent until the page's own Start.
 */

const SAMPLE = "Student name,Parent phone,Batch,Teacher\nRahul Sharma,9876543210,BCA 1st year,Mehta sir\nPriya Singh,+91 91234 56789,BBA 2nd year,Gupta madam\n";
const pick = "px-2 py-1.5 rounded-lg bg-black/40 border border-white/[0.12] text-[11px] text-white focus:outline-none";

const shown = (phone: string) => (phone.startsWith("91") && phone.length === 12 ? `+91 ${phone.slice(2, 7)} ${phone.slice(7)}` : `+${phone}`);

export default function ContactFileUpload({
  boxes,
  onRows,
}: {
  /** The boxes beside each number on this page, e.g. ["Name - said as {name}", "{{1}}"]. */
  boxes: string[];
  onRows: (rows: NumberRow[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ContactFileResult | null>(null);
  const [sources, setSources] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const read = async (chosen: File, phoneColumn?: string) => {
    setBusy(true);
    setError(null);
    try {
      const parsed = await contactFiles.parse(chosen, phoneColumn);
      setFile(chosen);
      setResult(parsed);
      setSources(boxes.map((b) => (/\{name\}/i.test(b) ? parsed.name_column ?? "" : "")));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this file.");
    } finally {
      setBusy(false);
    }
  };

  // The page's boxes changed (another template picked): keep what still lines up.
  useEffect(() => {
    if (!result) return;
    setSources((prev) => boxes.map((b, i) => prev[i] ?? (/\{name\}/i.test(b) ? result.name_column ?? "" : "")));
  }, [boxes.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!result) return;
    onRows(
      result.rows.map((r) => ({
        number: shown(r.phone),
        cells: boxes.map((_, i) => (sources[i] ? r.values[sources[i]] || "" : "")),
        fields: r.values,
      })),
    );
  }, [result, sources.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const sample = () => {
    const url = URL.createObjectURL(new Blob([SAMPLE], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "contact-list-sample.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const fields = result ? result.columns.filter((c) => c !== result.phone_column) : [];

  return (
    <div className="space-y-2 p-3 rounded-xl bg-white/[0.02] border border-white/[0.06]">
      <div className="flex items-center gap-3 flex-wrap">
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs text-white disabled:opacity-40 cursor-pointer"
        >
          <FileUp className="w-3.5 h-3.5" /> {busy ? "Reading..." : result ? "Upload another file" : "Upload a list (CSV or Excel)"}
        </button>
        <button type="button" onClick={sample} className="inline-flex items-center gap-1 text-[11px] text-os-text-dim hover:text-white">
          <Download className="w-3 h-3" /> Sample file
        </button>
        <input
          ref={input}
          type="file"
          accept=".csv,.xlsx,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => {
            const chosen = e.target.files?.[0];
            if (chosen) read(chosen);
            e.target.value = "";
          }}
        />
      </div>
      {!result && !error && (
        <p className="text-[11px] text-os-text-dim">
          Any columns, in any order - one must be the phone number. Every other column (a child&apos;s name, batch,
          plan, expiry, amount...) can be said in your text as {"{Column name}"}.
        </p>
      )}
      {error && <p className="text-[11px] text-rose-400">{error}</p>}
      {result && (
        <div className="space-y-2 text-[11px] text-os-text-dim">
          <p className="text-white">
            {result.rows.length} {result.rows.length === 1 ? "person" : "people"} from {result.total_lines} lines
            {result.skipped.length > 0 && <span className="text-amber-300"> · {result.skipped.length} skipped</span>}
          </p>
          {result.skipped.length > 0 && (
            <ul className="space-y-0.5 text-amber-300/90">
              {result.skipped.slice(0, 5).map((s) => <li key={s.line}>Line {s.line}: {s.reason}</li>)}
              {result.skipped.length > 5 && <li>...and {result.skipped.length - 5} more</li>}
            </ul>
          )}
          <div className="flex items-center gap-2 flex-wrap">
            <span>Phone number column</span>
            <select
              value={result.phone_column}
              onChange={(e) => file && read(file, e.target.value)}
              className={pick}
            >
              {result.columns.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          {boxes.map((b, i) => (
            <div key={b} className="flex items-center gap-2 flex-wrap">
              <span>{b} from</span>
              <select
                value={sources[i] ?? ""}
                onChange={(e) => setSources((prev) => boxes.map((_, k) => (k === i ? e.target.value : prev[k] ?? "")))}
                className={pick}
              >
                <option value="">- leave empty -</option>
                {fields.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          ))}
          {fields.length > 0 && (
            <p>
              Use in your text:{" "}
              {fields.map((c) => (
                <code key={c} className="mr-1.5 px-1.5 py-0.5 rounded bg-white/[0.06] text-emerald-300">{`{${c}}`}</code>
              ))}
            </p>
          )}
          <p>One phone on two lines (two children, one parent) is one call or message with both names.</p>
        </div>
      )}
    </div>
  );
}
