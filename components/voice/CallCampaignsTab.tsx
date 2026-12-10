"use client";

import React, { useEffect, useState } from "react";
import { PhoneOutgoing, AlertTriangle } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  parseNumberList,
  callCampaigns,
  callScripts,
  voice,
  type VoiceNumberInfo,
  type AudienceSegment,
  type AudienceKey,
  type CallCampaignPreview,
  type CallCampaign,
  type CallScript,
  type CallCampaignPurpose,
} from "@/lib/api";

const STATUS_VARIANT: Record<CallCampaign["status"], "emerald" | "amber" | "rose" | "cyan"> = {
  draft: "amber",
  sending: "cyan",
  sent: "emerald",
  paused: "amber",
  cancelled: "amber",
  failed: "rose",
};

/**
 * The typed list, one entry per line. A line with a name ("Rahul, 98765 43210") stays whole so the name reaches the
 * message; a line of numbers only may still hold several, split by commas or semicolons, as before.
 */
function numberLines(raw: string): string[] {
  return raw
    .split(/\n+/)
    .flatMap((line) => (/[A-Za-z\u0900-\u097F]/.test(line) ? [line] : parseNumberList(line)))
    .map((line) => line.trim())
    .filter(Boolean);
}

export function CallCampaignsTab() {
  const [audiences, setAudiences] = useState<AudienceSegment[]>([]);
  const [pastCampaigns, setPastCampaigns] = useState<CallCampaign[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [audience, setAudience] = useState<AudienceKey | null>(null);
  const [tag, setTag] = useState("");
  const [gonequietDays, setGoneQuietDays] = useState("30");
  const [numbersText, setNumbersText] = useState("");
  const [objective, setObjective] = useState("");
  // "talk": the AI calls and talks from the objective. "message": each call says the message below and hangs up.
  const [callKind, setCallKind] = useState<"talk" | "message">("talk");
  const [message, setMessage] = useState("");
  const [repeat, setRepeat] = useState(true);
  const briefReady = callKind === "message" ? message.trim() : objective.trim();
  const [scripts, setScripts] = useState<CallScript[]>([]);
  const [callScriptId, setCallScriptId] = useState<string | null>(null);
  const [purpose, setPurpose] = useState<CallCampaignPurpose | "">("");
  // "" = choose automatically (the number whose series suits the purpose)
  const [fromNumber, setFromNumber] = useState("");
  const [myNumbers, setMyNumbers] = useState<VoiceNumberInfo[]>([]);

  useEffect(() => {
    voice.myNumbers().then(setMyNumbers).catch(() => undefined);
  }, []);

  const [previewData, setPreviewData] = useState<CallCampaignPreview | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [a, c, s] = await Promise.all([
        callCampaigns.audiences(),
        callCampaigns.list(),
        callScripts.list(),
      ]);
      setAudiences(a);
      setPastCampaigns(c);
      setScripts(s);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load call campaigns.");
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const audienceParams = (): Record<string, unknown> => {
    if (audience === "by_tag") return { tag };
    if (audience === "gone_quiet") return { days: Number(gonequietDays) || 30 };
    if (audience === "numbers") return { numbers: numberLines(numbersText) };
    return {};
  };

  useEffect(() => {
    if (!audience || !briefReady) {
      setPreviewData(null);
      return;
    }
    if (audience === "by_tag" && !tag.trim()) {
      setPreviewData(null);
      return;
    }
    if (audience === "numbers" && numberLines(numbersText).length === 0) {
      setPreviewData(null);
      return;
    }

    let cancelled = false;
    const run = async () => {
      setIsPreviewing(true);
      setPreviewError(null);
      try {
        const result = await callCampaigns.preview({
          name: name || "Untitled",
          audience,
          audience_params: audienceParams(),
          objective: callKind === "message" ? "" : objective,
          message: callKind === "message" ? message : undefined,
        });
        if (!cancelled) setPreviewData(result);
      } catch (err) {
        if (!cancelled) {
          setPreviewError(err instanceof Error ? err.message : "Could not preview this campaign.");
        }
      } finally {
        if (!cancelled) setIsPreviewing(false);
      }
    };
    const t = setTimeout(run, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audience, tag, gonequietDays, numbersText, objective, callKind, message]);

  const handleLaunch = async () => {
    if (!audience || !purpose) return;
    setIsLaunching(true);
    setLaunchError(null);
    try {
      const created = await callCampaigns.create({
        name: name.trim() || "Untitled call campaign",
        audience,
        audience_params: audienceParams(),
        objective: callKind === "message" ? "" : objective.trim(),
        message: callKind === "message" ? message.trim() : undefined,
        repeat: callKind === "message" ? repeat : undefined,
        call_script_id: callKind === "message" ? undefined : callScriptId ?? undefined,
        purpose,
        connection_id: fromNumber || undefined,
      });
      await callCampaigns.send(created.id);
      setIsConfirmOpen(false);
      setName("");
      setAudience(null);
      setNumbersText("");
      setObjective("");
      setMessage("");
      setCallScriptId(null);
      setPurpose("");
      setPreviewData(null);
      await loadData();
    } catch (err) {
      setLaunchError(err instanceof Error ? err.message : "Could not launch this call campaign.");
    } finally {
      setIsLaunching(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-6">
        <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-[11px] text-amber-200/90 leading-relaxed">
            Automated outbound calling in India needs a business number in the right
            TRAI-registered series (140 for promotional, 160 for BFSI-only transactional/service)
            plus DLT registration - neither is available as an instant purchase the way a regular
            local number is. This places calls on whatever voice number is currently connected;
            getting a compliant number connected is a separate step, coordinated directly with
            Plivo, not something done here.
          </p>
        </div>

        {loadError && (
          <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-400">
            {loadError}
          </div>
        )}

        <GlassCard className="p-6 space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-white/[0.06]">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
              <PhoneOutgoing className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">New Call Campaign</h3>
              <p className="text-xs text-os-text-dim mt-0.5">
                Who to call, and why - the AI drafts the opening line from your objective.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-mono uppercase text-os-text-dim mb-2">
              Campaign name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Appointment reminders - this week"
              className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-mono uppercase text-os-text-dim mb-2">
              Who to call
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {audiences.map((a) => (
                <button
                  key={a.value}
                  type="button"
                  onClick={() => setAudience(a.value)}
                  className={`px-3 py-2.5 rounded-lg text-xs font-semibold border text-left transition-all ${
                    audience === a.value
                      ? "bg-cyan-500/10 border-cyan-500/50 text-white"
                      : "bg-white/[0.02] border-white/[0.06] text-os-text-dim hover:text-white"
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
            {audience === "by_tag" && (
              <input
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Tag label"
                className="mt-2 w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.12] text-xs text-white focus:border-cyan-500 focus:outline-none"
              />
            )}
            {audience === "gone_quiet" && (
              <input
                type="number"
                value={gonequietDays}
                onChange={(e) => setGoneQuietDays(e.target.value)}
                placeholder="Days of silence"
                className="mt-2 w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.12] text-xs text-white focus:border-cyan-500 focus:outline-none"
              />
            )}
            {audience === "numbers" && (
              <div className="mt-2 space-y-1.5">
                <textarea
                  value={numbersText}
                  onChange={(e) => setNumbersText(e.target.value)}
                  rows={3}
                  placeholder={"Your own number is the safest way to test, e.g.\n+91 98765 43210"}
                  className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.12] text-xs text-white focus:border-cyan-500 focus:outline-none font-mono resize-none"
                />
                <p className="text-[11px] text-os-text-dim">
                  One number per line (up to 200). For a message call, put a name on the same line to use
                  it as {"{name}"}: &quot;Rahul, 98765 43210&quot;. Only these numbers are
                  called - nobody else in your customer list. A number that is not a customer yet
                  is saved as one when you launch.
                </p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-mono uppercase text-os-text-dim mb-2">
              Purpose - which number series to call from
            </label>
            <select
              value={purpose}
              onChange={(e) => setPurpose(e.target.value as CallCampaignPurpose | "")}
              className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white font-mono focus:border-cyan-500 focus:outline-none"
            >
              <option value="">Choose a purpose</option>
              <option value="service">Service call (080 / 022 series)</option>
              <option value="promotional">Promotional call (140 series)</option>
            </select>
            <p className="text-[11px] text-os-text-dim mt-1.5">
              Indian rules require the number series to match the purpose.
            </p>
          </div>

          {myNumbers.filter((n) => n.use !== "inbound").length > 1 && (
            <div>
              <label className="block text-xs font-mono uppercase text-os-text-dim mb-2">Call from</label>
              <select
                value={fromNumber}
                onChange={(e) => setFromNumber(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white font-mono focus:border-cyan-500 focus:outline-none"
              >
                <option value="">Choose automatically (the number that suits the purpose)</option>
                {myNumbers.filter((n) => n.use !== "inbound").map((n) => (
                  <option key={n.connection_id} value={n.connection_id}>
                    {n.label === n.number ? n.number : `${n.label} - ${n.number}`}
                    {n.series_label ? ` (${n.series_label})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-mono uppercase text-os-text-dim mb-2">What the call does</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {([
                ["talk", "KROVA talks with them", "Opens with your objective and answers what they say."],
                ["message", "Says a message, then hangs up", "Your exact words, once or twice. No conversation."],
              ] as const).map(([kind, title, hint]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setCallKind(kind)}
                  className={`text-left px-4 py-3 rounded-xl border text-xs cursor-pointer ${
                    callKind === kind ? "border-cyan-500 bg-cyan-500/10 text-white" : "border-white/[0.12] text-os-text-dim hover:text-white"
                  }`}
                >
                  <span className="block font-semibold">{title}</span>
                  <span className="block mt-1 text-[11px] text-os-text-dim">{hint}</span>
                </button>
              ))}
            </div>
          </div>

          {callKind === "message" && (
            <div>
              <label className="block text-xs font-mono uppercase text-os-text-dim mb-2">Message to say</label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={3}
                maxLength={400}
                placeholder={"Namaste, aapka bachcha {name} aaj coaching nahi aaya. Dhanyavaad."}
                className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white focus:border-cyan-500 focus:outline-none resize-none"
              />
              <label className="mt-2 flex items-center gap-2 text-xs text-os-text-dim cursor-pointer">
                <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
                Say it twice, so it is not missed
              </label>
              <p className="text-[11px] text-os-text-dim mt-1.5">
                Read out in KROVA&apos;s voice, exactly as written, then the call ends. {"{name}"} is replaced by the
                name written beside each number, or left out when there is none.
              </p>
            </div>
          )}

          {callKind === "talk" && (
          <div>
            <label className="block text-xs font-mono uppercase text-os-text-dim mb-2">
              Objective - a brief, not a script
            </label>
            <textarea
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Remind them about their outstanding balance and offer to help them pay it"
              className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white focus:border-cyan-500 focus:outline-none resize-none"
            />
            <p className="text-[11px] text-os-text-dim mt-1.5">
              The AI drafts the actual opening line from this plus what it knows about each
              customer - never invents a figure or date that isn't real.
            </p>
          </div>
          )}

          {callKind === "talk" && scripts.length > 0 && (
            <div>
              <label className="block text-xs font-mono uppercase text-os-text-dim mb-2">
                Run a fixed script instead? (optional)
              </label>
              <select
                value={callScriptId ?? ""}
                onChange={(e) => setCallScriptId(e.target.value || null)}
                className="w-full px-4 py-2.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white font-mono focus:border-cyan-500 focus:outline-none"
              >
                <option value="">No - improvise from the objective above</option>
                {scripts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.questions.length} question{s.questions.length === 1 ? "" : "s"})
                  </option>
                ))}
              </select>
              {callScriptId && (
                <p className="text-[11px] text-os-text-dim mt-1.5">
                  The agent will work through this script&apos;s questions instead of improvising -
                  manage scripts in the Scripts tab.
                </p>
              )}
            </div>
          )}

          {previewError && <p className="text-xs text-red-400">{previewError}</p>}

          {previewData && (
            <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] space-y-3">
              <div className="flex items-center gap-4 text-xs">
                <span className="text-white font-bold">{previewData.will_reach} to call</span>
                {previewData.will_skip > 0 && (
                  <span className="text-os-text-dim">{previewData.will_skip} skipped</span>
                )}
              </div>
              {previewData.sample.length > 0 && (
                <div className="space-y-1.5">
                  {previewData.sample.map((s) => (
                    <div key={s.customer_id} className="flex items-center justify-between text-[11px] font-mono text-os-text-dim">
                      <span>{s.name || "Unnamed"}</span>
                      <span>{s.phone_masked}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              disabled={!previewData || previewData.will_reach === 0 || isPreviewing || !purpose}
              onClick={() => setIsConfirmOpen(true)}
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold shadow-md shadow-cyan-600/20 cursor-pointer"
            >
              Review & Launch
            </button>
          </div>
        </GlassCard>
      </div>

      <div>
        <GlassCard className="p-6">
          <h4 className="text-sm font-bold text-white mb-4">Campaign History</h4>
          {pastCampaigns.length === 0 ? (
            <EmptyState
              icon={PhoneOutgoing}
              title="No call campaigns yet"
              description="Launched campaigns and their outcomes will show up here."
            />
          ) : (
            <div className="space-y-3">
              {pastCampaigns.map((c) => (
                <div key={c.id} className="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-white truncate">{c.name}</span>
                    <Badge variant={STATUS_VARIANT[c.status]} size="sm">{c.status}</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[10px] font-mono text-os-text-dim">
                    <span>{c.recipients} total</span>
                    <span>{c.sent_count} placed</span>
                    <span>{c.failed_count} failed</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>

      <Modal
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        title="Launch this call campaign?"
        subtitle={`${previewData?.will_reach ?? 0} customers will be called shortly after you confirm`}
      >
        <div className="space-y-4">
          <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200/90">
            Real calls will only place successfully once a compliant voice number is connected
            and has Plivo credits - see the notice above the campaign builder.
          </div>
          {launchError && <p className="text-xs text-red-400">{launchError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsConfirmOpen(false)}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-os-text-dim hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleLaunch}
              disabled={isLaunching}
              className="px-5 py-2 rounded-lg text-xs font-bold text-white bg-cyan-600 hover:bg-cyan-500 shadow-md cursor-pointer disabled:opacity-50"
            >
              {isLaunching ? "Launching..." : "Confirm & Launch"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
