import { useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CircleHelp,
  Clock3,
  GitPullRequestArrow,
  RefreshCw,
  ShieldAlert,
  Siren,
} from "lucide-react";
import Markdown from "react-markdown";
import type { ApiHealth, Outcome, ReconResult } from "@shared/core/types";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { Button } from "@/components/motion/button/base";
import {
  Card,
  CardContent,
  CardDescription,
} from "@/components/motion/card";
import {
  formatDuration,
  outcomeLabel,
  verdictColor,
  verdictStatus,
} from "@/lib/presentation";
import { cn } from "@/lib/utils";

function SectionLabel({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <span className="text-muted-foreground">{icon}</span>
      <span className="rule-label">{children}</span>
    </div>
  );
}

export function VerdictPanel({
  result,
  health,
  simulating,
  onSimulate,
  onOutcome,
}: {
  result: ReconResult;
  health?: ApiHealth;
  simulating: boolean;
  onSimulate: () => void;
  onOutcome: (kind: Outcome["kind"]) => void;
}) {
  const triggered = result.findings.filter(
    (finding) => finding.status === "triggered",
  );
  const primary = triggered[0];
  const canSimulate =
    result.verdict !== "allow" &&
    triggered.some((finding) => finding.ruleId === "NW-REL-004");
  const outcome = outcomeLabel(result.outcome?.kind);
  const [coachMode, setCoachMode] = useState(false);
  const [notes, setNotes] = useState("");
  const showCoach = coachMode && triggered.length > 0;

  return (
    <Card className="overflow-hidden border-border-strong/70">
      <div className="relative border-b border-border/70 bg-[var(--card)] px-5 py-5 sm:px-6">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.3]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 92% 10%, color-mix(in oklch, var(--warning) 22%, transparent), transparent 36%), radial-gradient(circle at 10% 100%, color-mix(in oklch, var(--success) 10%, transparent), transparent 40%)",
          }}
        />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <AnimatedBadge status={verdictStatus(result.verdict)} size="sm">
                {result.verdictLabel}
              </AnimatedBadge>
              {primary ? (
                <span className="rounded-full border border-border bg-background/70 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {primary.ruleId}
                </span>
              ) : null}
              {primary?.decision ? (
                <span className="rounded-full border border-border bg-background/70 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {primary.decision}
                  {primary.goal ? ` · ${primary.goal}` : ""}
                </span>
              ) : null}
              {result.parentTraceId ? (
                <span className="rounded-full border border-[var(--success)]/20 bg-[var(--success)]/10 px-2 py-0.5 font-mono text-[10px] text-[var(--success)]">
                  re-check
                </span>
              ) : null}
              {outcome ? (
                <span className="rounded-full border border-[var(--success)]/20 bg-[var(--success)]/10 px-2 py-0.5 font-mono text-[10px] text-[var(--success)]">
                  {outcome}
                </span>
              ) : null}
            </div>
            <h2
              className={cn(
                "max-w-[46rem] text-[22px] font-semibold leading-[1.15] tracking-[-0.035em] sm:text-[27px]",
                verdictColor(result.verdict),
              )}
            >
              {result.headline}
            </h2>
            <CardDescription className="mt-2 max-w-[52rem] text-[12.5px]">
              {result.verdict === "clarify"
                ? "Recon needs one more detail before it can apply the release rules. This is a question, not a verdict, and the model is not allowed to fill the gap with a guess."
                : triggered.length > 0
                  ? `${triggered.length} rule${triggered.length === 1 ? "" : "s"} triggered against ${result.citations.length} handbook source${result.citations.length === 1 ? "" : "s"}. The verdict is computed outside the model and cannot be softened by it.`
                  : "No deterministic guardrail is triggered. Recon still attached the handbook source it used, so the answer can be checked."}
            </CardDescription>
          </div>
          <div className="hidden shrink-0 flex-col items-end gap-2 sm:flex">
            <div className="grid size-14 place-items-center rounded-full border border-border-strong/70">
              {result.verdict === "allow" ? (
                <BadgeCheck className="size-6 text-[var(--success)]" />
              ) : result.verdict === "block" ? (
                <Siren className="size-6 text-[var(--danger)]" />
              ) : result.verdict === "clarify" ? (
                <CircleHelp className="size-6 text-[var(--accent)]" />
              ) : (
                <ShieldAlert className="size-6 text-[var(--warning)]" />
              )}
            </div>
            <div className="text-right font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
              {result.model.finalSource}
              <br />
              {formatDuration(result.trace.durationMs)}
            </div>
          </div>
        </div>
      </div>

      {showCoach ? (
        <CardContent className="pt-5">
          <div className="rounded-xl border border-[var(--warning)]/30 bg-[var(--warning)]/[0.055] p-4 sm:p-5">
            <SectionLabel icon={<CircleHelp className="size-3.5" />}>
              pause — answer these first
            </SectionLabel>
            <p className="max-w-[52rem] text-[12.5px] leading-relaxed text-foreground/80">
              {primary ? primary.title : "This rule is triggered"}. Recon will not
              change the verdict based on your answer; the questions are the point.
            </p>
            <ol className="mt-4 space-y-2.5">
              {result.coaching.questions.slice(0, 2).map((question, index) => (
                <li key={question} className="flex gap-2.5 text-[13px] leading-relaxed">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-border-strong/70 font-mono text-[9px] text-muted-foreground">
                    {index + 1}
                  </span>
                  <span>{question}</span>
                </li>
              ))}
            </ol>
            <label
              htmlFor="coach-notes"
              className="mt-4 block text-[11px] font-medium text-muted-foreground"
            >
              Your answer (optional, stays in your browser)
            </label>
            <textarea
              id="coach-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
              placeholder="Who is on call, and have they seen this change?"
              className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-[12.5px] leading-relaxed outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-[var(--warning)]/60"
            />
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button size="sm" onClick={() => setCoachMode(false)}>
                Show the finding
                <ArrowRight className="size-3.5" />
              </Button>
              <button
                type="button"
                onClick={() => setCoachMode(false)}
                className="text-[11px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Skip the questions
              </button>
            </div>
          </div>
        </CardContent>
      ) : (
        <CardContent className="pt-5">
          <div className="answer-prose max-w-[54rem] text-[13.5px]">
            <Markdown>{result.answer}</Markdown>
          </div>

          {triggered.length ? (
            <div className="mt-6 rounded-xl border border-border bg-secondary/35 p-4 sm:p-5">
              <SectionLabel icon={<CircleHelp className="size-3.5" />}>
                Questions worth answering before you ship
              </SectionLabel>
              <ol className="grid gap-2.5 sm:grid-cols-2">
                {result.coaching.questions.map((question, index) => (
                  <li key={question} className="flex gap-2.5 text-[12.5px] leading-relaxed">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-border-strong/70 font-mono text-[9px] text-muted-foreground">
                      {index + 1}
                    </span>
                    <span>{question}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}

          {triggered.length ? (
            <div className="mt-4 grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
              <div className="rounded-xl border border-border bg-background p-4 sm:p-5">
                <SectionLabel icon={<GitPullRequestArrow className="size-3.5" />}>
                  the safe path
                </SectionLabel>
                <ol className="space-y-2">
                  {result.coaching.safeSteps.map((step) => (
                    <li key={step} className="flex gap-2.5 text-[12.5px] leading-relaxed">
                      <span className="mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full bg-[var(--success)]/12 text-[var(--success)]">
                        <Check className="size-3" />
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="rounded-xl border border-[var(--warning)]/20 bg-[var(--warning)]/[0.055] p-4 sm:p-5">
                <SectionLabel icon={<RefreshCw className="size-3.5" />}>
                  what changes this
                </SectionLabel>
                <ul className="space-y-2">
                  {result.coaching.changeVerdict.map((change) => (
                    <li
                      key={change}
                      className="flex gap-2 text-[12px] leading-relaxed text-foreground/75"
                    >
                      <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-[var(--warning)]" />
                      {change}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </CardContent>
      )}

      <CardContent className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-4">
        {triggered.length && !showCoach ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCoachMode(true)}
            className="border-[var(--warning)]/40 text-[var(--warning)]"
          >
            <CircleHelp className="size-3.5" />
            Think it through
          </Button>
        ) : null}
        {canSimulate ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onSimulate}
            disabled={simulating}
            className="border-border-strong/70"
          >
            <RefreshCw className={cn("size-3.5", simulating && "animate-spin")} />
            {simulating ? "Re-checking…" : "Simulate the completed loop"}
          </Button>
        ) : null}
        {triggered.length ? (
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOutcome("escalated")}
              className="text-muted-foreground"
            >
              <Siren className="size-3.5" />
              Log escalation
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOutcome("abandoned")}
              className="text-muted-foreground"
            >
              Log as abandoned
            </Button>
          </>
        ) : result.verdict === "clarify" ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <CircleHelp className="size-3.5 text-[var(--accent)]" />
            Answer the question above, then run the check again.
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <BadgeCheck className="size-3.5 text-[var(--success)]" />
            Conditions met. If the environment, day, or data changes, run it again.
          </span>
        )}
        <div className="ml-auto flex items-center gap-3 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1 font-mono">
            <Clock3 className="size-3" />
            {new Date(result.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
          <span className="font-mono">
            {health?.llm.provider ?? result.model.provider}/
            {result.model.model.length > 20
              ? `${result.model.model.slice(0, 20)}…`
              : result.model.model}
            {result.model.simulated ? " · offline" : ""}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
