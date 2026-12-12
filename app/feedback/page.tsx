"use client";

import React, { useEffect, useMemo, useState } from "react";
import { MessageCircle, PhoneCall, Plus, Star, Smile, Meh, Frown, X } from "lucide-react";
import { AppLayout } from "@/components/shell/AppLayout";
import { OwnerAdminOnly } from "@/components/shell/OwnerAdminOnly";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, Skeleton } from "@/components/ui/EmptyState";
import NameNumberRows, { filledRows, type NumberRow } from "@/components/campaigns/NameNumberRows";
import ContactFileUpload from "@/components/campaigns/ContactFileUpload";
import {
  callCampaigns, campaigns, feedbackCampaigns, templates,
  type AudienceKey, type AudienceSegment, type CallCampaignPurpose, type CallFeedbackResults,
  type FeedbackCampaignRow, type Template,
} from "@/lib/api";

/**
 * Feedback campaigns: the business's own questions, asked by call (one at a time on the call) or on WhatsApp (an
 * approved template is question 1, the rest go in the chat as each is answered) - and only what was asked and
 * answered shown back. Backend: services/api/routers/feedback_campaigns.py, shared/care/surveys.py.
 */

const field = "w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.12] text-xs text-white focus:border-emerald-500 focus:outline-none";
const label = "block text-[11px] font-mono uppercase text-os-text-dim mb-1.5";
const MAX_QUESTIONS = 8;
// Fields a WhatsApp template's {{n}} can take when the audience is not typed numbers (shared/campaigns/audience.py).
const VALUE_FIELDS = [
  ["name", "Their name"], ["amount", "Amount they owe"], ["due_date", "Due date"], ["description", "What it is for"],
] as const;

function face(rating: number | null) {
  if (rating === null) return <span className="text-[11px] text-os-text-dim">-</span>;
  const Icon = rating >= 4 ? Smile : rating === 3 ? Meh : Frown;
  const color = rating >= 4 ? "text-emerald-400" : rating === 3 ? "text-amber-300" : "text-rose-400";
  return <span className={`inline-flex items-center gap-1 text-xs font-bold ${color}`}><Icon className="w-4 h-4" />{rating}/5</span>;
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function FeedbackCampaignsPage() {
  const [list, setList] = useState<FeedbackCampaignRow[] | null>(null);
  const [chosen, setChosen] = useState<FeedbackCampaignRow | null>(null);

  const load = (pick?: { id: string; channel: "call" | "whatsapp" }) =>
    feedbackCampaigns
      .list()
      .then((rows) => {
        setList(rows);
        setChosen((current) => {
          const want = pick ?? current;
          return rows.find((r) => want && r.id === want.id && r.channel === want.channel) ?? rows[0] ?? null;
        });
      })
      .catch(() => setList([]));
  useEffect(() => {
    load();
  }, []);

  return (
    <AppLayout title="Feedback" subtitle="Ask your own questions by call or on WhatsApp, and see only the answers">
      <div className="space-y-5">
        <NewCampaignCard onLaunched={(row) => load(row)} />

        {!list ? (
          <Skeleton className="h-32 w-full" />
        ) : list.length === 0 ? (
          <GlassCard className="p-5">
            <EmptyState icon={Smile} title="No feedback campaigns yet" description="Run one above - the answers show here." />
          </GlassCard>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
            <GlassCard className="p-2 h-fit">
              {list.map((c) => {
                const active = chosen?.id === c.id && chosen.channel === c.channel;
                const Icon = c.channel === "call" ? PhoneCall : MessageCircle;
                return (
                  <button
                    key={`${c.channel}-${c.id}`}
                    type="button"
                    onClick={() => setChosen(c)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg cursor-pointer ${active ? "bg-emerald-500/10" : "hover:bg-white/[0.03]"}`}
                  >
                    <span className="flex items-center gap-2 text-xs text-white font-semibold">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${c.channel === "call" ? "text-cyan-400" : "text-emerald-400"}`} />
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="block text-[10px] text-os-text-dim mt-0.5">
                      {c.channel === "call" ? "By call" : "On WhatsApp"} · {c.sent} reached · {when(c.created_at)}
                    </span>
                  </button>
                );
              })}
            </GlassCard>
            {chosen && <Answers key={`${chosen.channel}-${chosen.id}`} row={chosen} />}
          </div>
        )}
      </div>
    </AppLayout>
  );
}

function Answers({ row }: { row: FeedbackCampaignRow }) {
  const [results, setResults] = useState<CallFeedbackResults | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    feedbackCampaigns
      .answers(row.channel, row.id)
      .then(setResults)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the answers."));
  }, [row.channel, row.id]);

  if (error) return <GlassCard className="p-5"><p className="text-xs text-rose-400">{error}</p></GlassCard>;
  if (!results) return <Skeleton className="h-48 w-full" />;
  const spreadMax = Math.max(1, ...Object.values(results.spread));
  const unhappy = (results.spread["1"] || 0) + (results.spread["2"] || 0);

  return (
    <GlassCard className="p-5 space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-white">{results.name}</h3>
        <ol className="mt-1.5 space-y-0.5 text-[11px] text-os-text-dim list-decimal list-inside">
          {results.questions.map((q) => <li key={q}>{q}</li>)}
        </ol>
      </div>
      <div className="grid gap-3 grid-cols-3">
        <Tile title="Average rating" value={<>{results.average ?? "-"} <Star className="w-4 h-4 text-amber-300 fill-amber-300" /></>} hint="from question 1" />
        <Tile title="Answered" value={<>{results.answered}<span className="text-sm text-os-text-dim"> / {results.called}</span></>} hint={row.channel === "call" ? "of the calls placed" : "of the messages sent"} />
        <Tile title="Unhappy (1-2)" value={<span className="text-rose-400">{unhappy}</span>} hint="worth a call back" />
      </div>
      {Object.values(results.spread).some(Boolean) && (
        <div className="space-y-1.5">
          {[5, 4, 3, 2, 1].map((r) => (
            <div key={r} className="flex items-center gap-2 text-[11px] text-os-text-dim">
              <span className="w-6">{r}★</span>
              <span className="flex-1 h-2 rounded-full bg-white/[0.05] overflow-hidden">
                <span className={`block h-full ${r >= 4 ? "bg-emerald-500" : r === 3 ? "bg-amber-400" : "bg-rose-500"}`}
                  style={{ width: `${(100 * (results.spread[String(r)] || 0)) / spreadMax}%` }} />
              </span>
              <span className="w-8 text-right">{results.spread[String(r)] || 0}</span>
            </div>
          ))}
        </div>
      )}
      {results.rows.length === 0 ? (
        <p className="text-xs text-os-text-dim">
          No answers yet - {row.channel === "call" ? "they show a minute after each call ends" : "they show as people reply"}.
        </p>
      ) : (
        <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.06]">
          {results.rows.map((r, i) => (
            <div key={i} className="px-4 py-3 flex items-start gap-3">
              <span className="w-14 shrink-0 pt-0.5">{face(r.rating)}</span>
              <span className="min-w-0 flex-1 space-y-1.5">
                <span className="block text-sm text-white font-semibold truncate">
                  {r.customer_name || "Unnamed customer"}
                  <span className="text-[11px] text-os-text-dim font-normal"> · {when(r.answered_at)}</span>
                </span>
                {r.answers.map((a) => (
                  <span key={a.question} className="block text-[11px]">
                    <span className="text-os-text-dim">{a.question}</span>
                    <span className="block text-xs text-white/90">“{a.answer}”</span>
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
}

function Tile({ title, value, hint }: { title: string; value: React.ReactNode; hint: string }) {
  return (
    <div className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06]">
      <span className="block text-[10px] font-mono uppercase text-os-text-dim">{title}</span>
      <span className="flex items-center gap-1 text-xl font-bold text-white mt-1">{value}</span>
      <span className="block text-[10px] text-os-text-dim mt-0.5">{hint}</span>
    </div>
  );
}

function NewCampaignCard({ onLaunched }: { onLaunched: (row: { id: string; channel: "call" | "whatsapp" }) => void }) {
  const [channel, setChannel] = useState<"call" | "whatsapp">("call");
  const [name, setName] = useState("");
  const [audiences, setAudiences] = useState<AudienceSegment[]>([]);
  const [audience, setAudience] = useState<AudienceKey>("numbers");
  const [tag, setTag] = useState("");
  const [quietDays, setQuietDays] = useState("30");
  const [rows, setRows] = useState<NumberRow[]>([]);
  const [questions, setQuestions] = useState<string[]>(["", ""]);
  const [opening, setOpening] = useState("");
  const [purpose, setPurpose] = useState<CallCampaignPurpose | "">("service");
  const [allTemplates, setAllTemplates] = useState<Template[]>([]);
  const [templateName, setTemplateName] = useState("");
  const [valueFields, setValueFields] = useState<string[]>([]);
  const [reach, setReach] = useState<{ will: number; skip: number; reasons: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    callCampaigns.audiences().then(setAudiences).catch(() => undefined);
    templates.list().then(setAllTemplates).catch(() => undefined);
  }, []);

  const usable = useMemo(
    () => allTemplates.filter((t) => t.sendable && !t.is_carousel && t.status.toLowerCase() === "approved"),
    [allTemplates],
  );
  const template = channel === "whatsapp" ? usable.find((t) => t.name === templateName) ?? null : null;
  const templateVars = template ? template.variables.map((_, i) => `{{${i + 1}}}`) : [];
  useEffect(() => setValueFields(templateVars.map(() => "name")), [templateName]); // eslint-disable-line react-hooks/exhaustive-deps

  const asked = questions.map((q) => q.trim()).filter(Boolean);
  const typed = filledRows(rows);
  const columns = ["Name - said as {name}", ...(audience === "numbers" ? templateVars : [])];
  const lines = typed.map((r) => (r.cells[0]?.trim() ? `${r.cells[0].trim()}, ${r.number.trim()}` : r.number.trim()));

  const audienceParams = (): Record<string, unknown> | undefined => {
    if (audience === "by_tag") return { tag: tag.trim() };
    if (audience === "gone_quiet") return { days: Number(quietDays) || 30 };
    if (audience !== "numbers") return undefined;
    // An uploaded list's other columns, per number, for {Header} in the questions.
    const withFields = typed.filter((r) => r.fields);
    const rowFields = withFields.length
      ? { row_fields: Object.fromEntries(withFields.map((r) => [r.number.trim(), r.fields])) }
      : {};
    if (channel === "call") return { numbers: lines, ...rowFields };
    return {
      ...rowFields,
      numbers: lines,
      row_values: Object.fromEntries(typed.map((r) => [r.number.trim(), templateVars.map((_, i) => (r.cells[i + 1] || "").trim())])),
      row_count: templateVars.length,
    };
  };
  const mapping = audience === "numbers" ? templateVars.map((_, i) => `row:${i + 1}`) : valueFields;
  const firstQuestion = template ? (template.body_text || template.name).slice(0, 300) : "";

  const ready =
    !!name.trim() &&
    (channel === "call" ? asked.length > 0 && !!purpose : !!template) &&
    (audience !== "numbers" || typed.length > 0) &&
    (audience !== "by_tag" || !!tag.trim());

  // How many it reaches, before anything is sent.
  useEffect(() => {
    setConfirming(false);
    if (!ready) {
      setReach(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const p =
          channel === "call"
            ? await callCampaigns.preview({ name, audience, audience_params: audienceParams(), objective: "", questions: asked })
            : await campaigns.preview({
                name, audience, audience_params: audienceParams(), template_name: template!.name,
                template_language: template!.language, variable_mapping: mapping,
              });
        if (!cancelled) {
          setReach({ will: p.will_reach, skip: p.will_skip, reasons: p.skipped_reasons.map((r) => r.reason) });
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setReach(null);
          setError(e instanceof Error ? e.message : "Could not check who this reaches.");
        }
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, channel, audience, tag, quietDays, JSON.stringify(rows), templateName, JSON.stringify(valueFields), asked.length]);

  const launch = async () => {
    setBusy(true);
    setError(null);
    try {
      if (channel === "call") {
        const created = await callCampaigns.create({
          name: name.trim(), audience, audience_params: audienceParams(), objective: "", questions: asked,
          opening: opening.trim() || undefined,
          purpose: purpose || undefined,
        });
        await callCampaigns.send(created.id);
        onLaunched({ id: created.id, channel: "call" });
      } else {
        const created = await campaigns.create({
          name: name.trim(), audience, audience_params: audienceParams(), template_name: template!.name,
          template_language: template!.language, variable_mapping: mapping,
          feedback_questions: [firstQuestion, ...asked],
        });
        await campaigns.send(created.id);
        onLaunched({ id: created.id, channel: "whatsapp" });
      }
      setName("");
      setRows([]);
      setQuestions(["", ""]);
      setConfirming(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start this campaign.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <GlassCard className="p-5 space-y-4">
      <h3 className="text-sm font-semibold text-white flex items-center gap-2">
        <Plus className="w-4 h-4 text-emerald-400" /> New feedback campaign
      </h3>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <span className={label}>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Parents feedback - December" className={field} />
        </div>
        <div>
          <span className={label}>Ask by</span>
          <div className="grid grid-cols-2 gap-2">
            {([["call", "Call", PhoneCall], ["whatsapp", "WhatsApp", MessageCircle]] as const).map(([key, text, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setChannel(key)}
                className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                  channel === key ? "border-emerald-500 bg-emerald-500/10 text-white" : "border-white/[0.12] text-os-text-dim hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {text}
              </button>
            ))}
          </div>
        </div>
      </div>

      {channel === "whatsapp" && (
        <div>
          <span className={label}>Question 1 - an approved WhatsApp template</span>
          <select value={templateName} onChange={(e) => setTemplateName(e.target.value)} className={field}>
            <option value="">Choose a template</option>
            {usable.map((t) => (
              <option key={`${t.name}-${t.language}`} value={t.name}>{t.name} ({t.category.toLowerCase()})</option>
            ))}
          </select>
          {template?.body_text && <p className="text-[11px] text-white/80 mt-1.5">“{template.body_text}”</p>}
          <p className="text-[11px] text-os-text-dim mt-1">
            WhatsApp lets a business start a chat only with a template Meta has approved, so the first question is a
            template (make one on the WhatsApp page, e.g. &quot;Namaste! {"{{1}}"} ki class kaisi lag rahi hai? 1 se 5 mein
            batayiye.&quot;). Each reply then gets the next question below, in the chat.
          </p>
        </div>
      )}

      {channel === "call" && (
        <div>
          <span className={label}>Opening line - the first thing the person hears</span>
          <input
            value={opening}
            maxLength={300}
            onChange={(e) => setOpening(e.target.value)}
            placeholder="Namaste, main Sunrise Classes se Priya bol rahi hoon, aapka feedback lena tha."
            className={field}
          />
          <p className="text-[11px] text-os-text-dim mt-1.5">
            Question 1 is asked right after it. Left empty, the call says: &quot;Hello, this is (your business name from
            Settings), calling for your feedback.&quot;
          </p>
        </div>
      )}

      <div>
        <span className={label}>
          {channel === "call" ? "Questions - asked one at a time, in this order" : "Then ask in the chat, one at a time"}
        </span>
        <div className="space-y-2">
          {questions.map((q, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="text-xs font-mono text-os-text-dim w-5 shrink-0">{channel === "call" ? i + 1 : i + 2}.</span>
              <input
                value={q}
                maxLength={300}
                onChange={(e) => setQuestions((prev) => prev.map((v, idx) => (idx === i ? e.target.value : v)))}
                placeholder={
                  channel === "call" && i === 0
                    ? "{name} ki class kaisi lag rahi hai? 1 se 5 mein kitna denge?"
                    : i <= 1 ? "Kya kuch behtar kar sakte hain?" : "Another question"
                }
                className={field}
              />
              <button
                type="button"
                onClick={() => setQuestions((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== i) : [""]))}
                className="text-os-text-dim hover:text-white"
                aria-label="Remove this question"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
        {questions.length < MAX_QUESTIONS - (channel === "whatsapp" ? 1 : 0) && (
          <button type="button" onClick={() => setQuestions((prev) => [...prev, ""])} className="mt-2 text-[11px] text-emerald-400 hover:underline">
            + Add a question
          </button>
        )}
        <p className="text-[11px] text-os-text-dim mt-1.5">
          {channel === "call"
            ? "Make the first one a 1 to 5 rating - it becomes the average below. Asked in the person's own language; a busy person is thanked and the call ends."
            : "Answers are kept exactly as typed. \"stop\" ends it. Make question 1 (the template) a 1 to 5 rating for the average below."}{" "}
          {"{name}"} is the name written beside each number.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <span className={label}>Who to ask</span>
          <select value={audience} onChange={(e) => setAudience(e.target.value as AudienceKey)} className={field}>
            {audiences.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </div>
        {audience === "by_tag" && (
          <div>
            <span className={label}>Tag</span>
            <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="e.g. BCA batch 2026" className={field} />
          </div>
        )}
        {audience === "gone_quiet" && (
          <div>
            <span className={label}>Quiet for at least (days)</span>
            <input value={quietDays} onChange={(e) => setQuietDays(e.target.value)} inputMode="numeric" className={field} />
          </div>
        )}
        {channel === "call" && (
          <div>
            <span className={label}>Purpose - which number series calls</span>
            <select value={purpose} onChange={(e) => setPurpose(e.target.value as CallCampaignPurpose)} className={field}>
              <option value="service">Service call (080 / 022 series)</option>
              <option value="promotional">Promotional call (140 series)</option>
            </select>
          </div>
        )}
      </div>

      {audience === "numbers" && (
        <div className="space-y-1.5">
          <ContactFileUpload boxes={columns} onRows={setRows} />
          <NameNumberRows rows={rows} onChange={setRows} columns={columns} focusClass="focus:border-emerald-500" />
          <p className="text-[11px] text-os-text-dim">
            Your own number is the safest way to test. Paste a whole list (one person per line) into any box and it fills
            the rows.{templateVars.length > 0 && ` Fill ${templateVars.join(", ")} of the template for each number; a number with one left empty is skipped.`}
          </p>
        </div>
      )}

      {channel === "whatsapp" && audience !== "numbers" && templateVars.length > 0 && (
        <div className="space-y-2">
          <span className={label}>Fill the template&apos;s blanks from</span>
          {templateVars.map((v, i) => (
            <div key={v} className="flex items-center gap-2">
              <span className="text-xs font-mono text-os-text-dim w-10">{v}</span>
              <select
                value={valueFields[i] || "name"}
                onChange={(e) => setValueFields((prev) => prev.map((x, idx) => (idx === i ? e.target.value : x)))}
                className={field}
              >
                {VALUE_FIELDS.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
              </select>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-xs text-rose-400">{error}</p>}
      {reach && (
        <p className="text-xs text-white">
          <span className="font-bold">{reach.will}</span> {channel === "call" ? "to call" : "to message"}
          {reach.skip > 0 && <span className="text-os-text-dim"> · {reach.skip} skipped ({Array.from(new Set(reach.reasons)).join("; ")})</span>}
        </p>
      )}

      <div className="flex items-center gap-2">
        {!confirming ? (
          <button
            type="button"
            disabled={!ready || !reach || reach.will === 0 || busy}
            onClick={() => setConfirming(true)}
            className="px-4 py-2 rounded-lg bg-emerald-500 text-black text-xs font-bold disabled:opacity-40 cursor-pointer"
          >
            Start
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={launch}
              className="px-4 py-2 rounded-lg bg-emerald-500 text-black text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              {busy ? "Starting..." : `Yes, ${channel === "call" ? "call" : "message"} ${reach?.will ?? 0} now`}
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="text-xs text-os-text-dim hover:text-white">
              Cancel
            </button>
          </>
        )}
        <Badge variant="default" size="sm">{channel === "call" ? "Calls cost from your wallet" : "Meta charges per template message"}</Badge>
      </div>
    </GlassCard>
  );
}

export default function Page() {
  return (
    <OwnerAdminOnly title="Feedback">
      <FeedbackCampaignsPage />
    </OwnerAdminOnly>
  );
}
