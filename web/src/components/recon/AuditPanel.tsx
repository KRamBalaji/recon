import { ArrowUpRight, History, ShieldCheck } from "lucide-react";
import type { TraceSummary } from "@shared/core/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/motion/card";
import { outcomeLabel, timeAgo, verdictDot } from "@/lib/presentation";
import { cn } from "@/lib/utils";

export function AuditPanel({
  traces,
  currentId,
  loading,
  onSelect,
}: {
  traces: TraceSummary[];
  currentId?: string;
  loading: boolean;
  onSelect: (traceId: string) => void;
}) {
  return (
    <Card className="border-border-strong/70">
      <CardHeader className="gap-1 pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-1.5 text-[13px] tracking-[-0.01em]">
            <History className="size-3.5 text-muted-foreground" />
            Audit log
          </CardTitle>
          <span className="font-mono text-[10px] text-muted-foreground">
            {traces.length}
          </span>
        </div>
        <CardDescription className="text-[11px]">
          Every check, and what the person did next.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="space-y-1">
          {traces.map((trace) => {
            const outcome = outcomeLabel(trace.outcome?.kind);
            const active = trace.traceId === currentId;
            return (
              <button
                key={trace.traceId}
                type="button"
                onClick={() => onSelect(trace.traceId)}
                className={cn(
                  "group w-full rounded-lg border px-2.5 py-2 text-left transition-colors",
                  active
                    ? "border-border-strong bg-secondary/60"
                    : "border-transparent hover:border-border hover:bg-secondary/30",
                )}
              >
                <div className="flex items-start gap-2">
                  <span
                    className={cn(
                      "mt-1.5 size-1.5 shrink-0 rounded-full",
                      verdictDot(trace.verdict),
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 block text-[11px] leading-snug text-foreground/80">
                      {trace.question}
                    </span>
                    <span className="mt-1 flex items-center gap-1.5 font-mono text-[9px] text-muted-foreground">
                      <span>{timeAgo(trace.createdAt)}</span>
                      {trace.topRuleId ? <span>· {trace.topRuleId}</span> : null}
                      {outcome ? (
                        <span className="text-[var(--success)]">· {outcome}</span>
                      ) : null}
                    </span>
                  </span>
                  <ArrowUpRight className="mt-0.5 size-3 shrink-0 text-muted-foreground/40 transition-colors group-hover:text-foreground" />
                </div>
              </button>
            );
          })}
          {traces.length === 0 ? (
            <p className="py-4 text-center text-[11px] text-muted-foreground">
              {loading ? "Loading traces…" : "No checks yet. Ask Recon first."}
            </p>
          ) : null}
        </div>

        <div className="mt-4 flex gap-2 rounded-lg border border-[var(--success)]/15 bg-[var(--success)]/[0.04] p-3">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-[var(--success)]" />
          <p className="text-[10.5px] leading-relaxed text-muted-foreground">
            The audit file is local JSONL (`.recon/traces.jsonl`). Outcomes are
            appended separately, so a warning and its resolution stay together.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

export function ControlLoop() {
  const steps = [
    {
      k: "01",
      title: "Read the handbook",
      body: "Search Northwind's own pages. Every claim can be traced to a section and a date.",
    },
    {
      k: "02",
      title: "Evaluate the rules",
      body: "Facts and verdicts are computed before the model writes a word. The model cannot overrule them.",
    },
    {
      k: "03",
      title: "Validate the answer",
      body: "The model drafts, the validator checks citations and forbidden claims, and a repair pass follows.",
    },
  ];
  return (
    <Card variant="muted" className="border-border/60 bg-secondary/35">
      <CardHeader className="gap-1 pb-3">
        <CardTitle className="text-[13px] tracking-[-0.01em]">
          The bit that matters
        </CardTitle>
        <CardDescription className="text-[11px]">
          A model is not the last line of defense.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        {steps.map((step) => (
          <div key={step.k} className="flex gap-2.5">
            <span className="mt-0.5 font-mono text-[9px] text-muted-foreground">
              {step.k}
            </span>
            <div>
              <div className="text-[11.5px] font-medium">{step.title}</div>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted-foreground">
                {step.body}
              </p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
