import {
  AlertTriangle,
  BookOpenText,
  Check,
  ChevronDown,
  CircleDashed,
  FileSearch,
  GitBranch,
  Microscope,
  ScanSearch,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { ReconResult } from "@shared/core/types";
import { AgentActivity, type AgentActivityItem } from "@/components/agents/agent-activity";
import { Citations, type CitationItem } from "@/components/agents/citations";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/motion/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { cn } from "@/lib/utils";

function statusBadge(status: "triggered" | "satisfied" | "not_applicable") {
  if (status === "triggered") return { status: "warning" as const, label: "triggered" };
  if (status === "satisfied") return { status: "success" as const, label: "satisfied" };
  return { status: "neutral" as const, label: "not applicable" };
}

const stepIcon: Record<string, React.ReactNode> = {
  read: <BookOpenText className="size-3.5" />,
  search: <Search className="size-3.5" />,
  policy: <ShieldCheck className="size-3.5" />,
  model: <Sparkles className="size-3.5" />,
  validate: <Microscope className="size-3.5" />,
  repair: <GitBranch className="size-3.5" />,
  final: <Check className="size-3.5" />,
};

function FindingCard({
  finding,
  index,
}: {
  finding: ReconResult["findings"][number];
  index: number;
}) {
  const badge = statusBadge(finding.status);
  return (
    <article
      className={cn(
        "rounded-xl border bg-background p-4 transition-colors",
        finding.status === "triggered"
          ? "border-[var(--warning)]/25"
          : "border-border",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] font-medium text-muted-foreground">
          {String(index + 1).padStart(2, "0")}
        </span>
        <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-medium">
          {finding.ruleId}
        </span>
        <AnimatedBadge status={badge.status} size="sm" showIcon={false}>
          {badge.label}
        </AnimatedBadge>
        <span className="ml-auto font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
          {finding.severity}
        </span>
      </div>
      <h3 className="mt-2 text-[13.5px] font-medium leading-snug tracking-[-0.01em]">
        {finding.title}
      </h3>
      <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
        {finding.reason}
      </p>
      {finding.decision || finding.goal ? (
        <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
          {finding.decision ? `${finding.decision} · ` : ""}
          {finding.goal ?? "no goal recorded"}
        </p>
      ) : null}

      {finding.unmet.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="rule-label mt-1">still missing</span>
          {finding.unmet.map((item) => (
            <span
              key={item}
              className="rounded-full border border-[var(--warning)]/20 bg-[var(--warning)]/8 px-2 py-0.5 text-[10px] text-foreground/75"
            >
              {item}
            </span>
          ))}
        </div>
      ) : null}

      <details className="group mt-3">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground">
          <ChevronDown className="size-3 transition-transform group-open:rotate-180" />
          evidence and coaching
        </summary>
        <div className="mt-2 space-y-3 border-l border-border pl-3">
          <blockquote className="text-[11.5px] leading-relaxed text-foreground/70">
            “{finding.evidence.quote}”
            <footer className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
              {finding.evidence.docTitle} › {finding.evidence.section} · updated{" "}
              {finding.evidence.updated}
            </footer>
          </blockquote>
          {finding.coaching.length ? (
            <ul className="space-y-1">
              {finding.coaching.map((question) => (
                <li
                  key={question}
                  className="flex gap-1.5 text-[11.5px] leading-relaxed text-muted-foreground"
                >
                  <span className="text-[var(--warning)]">?</span>
                  {question}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </details>
    </article>
  );
}

export function EvidencePanel({ result }: { result: ReconResult }) {
  const heading =
    result.verdict === "allow"
      ? "Why Recon cleared it"
      : result.verdict === "clarify"
        ? "What Recon still needs"
        : "Why Recon said no";
  const triggered = result.findings.filter((finding) => finding.status === "triggered");
  const settled = result.findings.filter((finding) => finding.status !== "triggered");
  const citations: CitationItem[] = result.citations.map((citation) => ({
    id: citation.docId,
    title: `${citation.docTitle} › ${citation.section}`,
    domain: `${citation.docId} · ${citation.owner} · ${citation.updated}`,
    icon: <BookOpenText className="size-3.5" />,
  }));
  const activity: AgentActivityItem[] = result.trace.steps.map((step) => ({
    id: step.id,
    type: "trace" as const,
    kind: step.kind,
    label: step.label,
    detail: (
      <span>
        {step.detail}
        <span className="ml-2 font-mono text-[9px] text-muted-foreground/70">
          {step.ms}ms
        </span>
      </span>
    ),
    icon: stepIcon[step.kind] ?? <CircleDashed className="size-3.5" />,
  }));

  return (
    <Card className="overflow-hidden border-border-strong/70">
      <CardHeader className="gap-2 border-b border-border/70 pb-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-[15px] tracking-[-0.02em]">
              {heading}
            </CardTitle>
            <CardDescription>
              Rule findings, handbook evidence, and the loop that produced the
              answer.
            </CardDescription>
          </div>
          <div className="hidden items-center gap-1.5 sm:flex">
            {result.model.validation.length > 0 ? (
              <AnimatedBadge status="warning" size="sm">
                draft repaired
              </AnimatedBadge>
            ) : (
              <AnimatedBadge status="success" size="sm">
                draft passed
              </AnimatedBadge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        <Tabs defaultValue="findings" variant="pill" icons="selected">
          <TabsList className="bg-secondary/60">
            <TabsTrigger value="findings" icon={<AlertTriangle className="size-3.5" />}>
              Findings
              <span className="ml-1 font-mono text-[9px] opacity-60">
                {triggered.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="sources" icon={<BookOpenText className="size-3.5" />}>
              Sources
              <span className="ml-1 font-mono text-[9px] opacity-60">
                {result.citations.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="trace" icon={<ScanSearch className="size-3.5" />}>
              Trace
              <span className="ml-1 font-mono text-[9px] opacity-60">
                {result.trace.steps.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="rules" icon={<ShieldCheck className="size-3.5" />}>
              Rules
              <span className="ml-1 font-mono text-[9px] opacity-60">
                {result.checkedRules.length}
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="findings">
            <div className="space-y-2.5">
              {triggered.length ? (
                triggered.map((finding, index) => (
                  <FindingCard key={finding.ruleId} finding={finding} index={index} />
                ))
              ) : result.verdict === "clarify" && result.clarification ? (
                <div className="rounded-xl border border-[var(--accent)]/25 bg-[var(--accent)]/5 p-5">
                  <CircleDashed className="mx-auto size-6 text-[var(--accent)]" />
                  <p className="mt-2 text-center text-[13px] font-medium">
                    No rule has been applied yet
                  </p>
                  <ul className="mx-auto mt-3 max-w-xl space-y-1.5">
                    {result.clarification.questions.map((question) => (
                      <li
                        key={question}
                        className="text-[11.5px] leading-relaxed text-muted-foreground"
                      >
                        {question}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-center text-[11px] text-muted-foreground">
                    {result.clarification.missing.join(" + ")} missing
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-[var(--success)]/20 bg-[var(--success)]/5 p-5 text-center">
                  <Check className="mx-auto size-6 text-[var(--success)]" />
                  <p className="mt-2 text-[13px] font-medium">No rule triggered</p>
                  <p className="mt-1 text-[11.5px] text-muted-foreground">
                    The conditions Recon checks are met, and the handbook source
                    stays attached below.
                  </p>
                </div>
              )}
              {settled.length ? (
                <div className="pt-2">
                  <div className="rule-label mb-2">also checked</div>
                  <div className="space-y-1.5">
                    {settled.map((finding) => {
                      const badge = statusBadge(finding.status);
                      return (
                        <div
                          key={finding.ruleId}
                          className="flex items-center gap-2 rounded-lg border border-border/70 px-3 py-2"
                        >
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {finding.ruleId}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[11.5px] text-foreground/75">
                            {finding.title}
                          </span>
                          <AnimatedBadge
                            status={badge.status}
                            size="sm"
                            showIcon={false}
                          >
                            {badge.label}
                          </AnimatedBadge>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          </TabsContent>

          <TabsContent value="sources">
            <div className="space-y-4">
              <Citations
                citations={citations}
                title={`Northwind sources (${citations.length})`}
                defaultOpen
              />
              <div>
                <div className="rule-label mb-2 flex items-center gap-1.5">
                  <FileSearch className="size-3" />
                  retrieved passages
                </div>
                <div className="space-y-1.5">
                  {result.retrieved.map((hit) => (
                    <details
                      key={hit.chunk.id}
                      className="group rounded-lg border border-border/70 px-3 py-2"
                    >
                      <summary className="flex cursor-pointer list-none items-center gap-2">
                        <span className="font-mono text-[9px] text-muted-foreground">
                          {hit.score.toFixed(2)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[11.5px]">
                          {hit.chunk.title} › {hit.chunk.section}
                        </span>
                        <ChevronDown className="size-3 text-muted-foreground transition-transform group-open:rotate-180" />
                      </summary>
                      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                        {hit.snippet}
                      </p>
                    </details>
                  ))}
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="trace">
            <div className="space-y-4">
              <AgentActivity
                items={activity}
                status="complete"
                contentType="trace"
                defaultOpen
                collapseOnComplete={false}
                summary={`${result.trace.steps.length} steps · ${result.trace.durationMs}ms`}
              />
              <div className="grid gap-2 sm:grid-cols-3">
                <div className="rounded-lg border border-border/70 p-3">
                  <div className="rule-label">model</div>
                  <div className="mt-1 font-mono text-[11px]">
                    {result.model.provider}/{result.model.model}
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    {result.model.simulated ? "scripted offline stand-in" : "live API"}
                  </div>
                </div>
                <div className="rounded-lg border border-border/70 p-3">
                  <div className="rule-label">validator</div>
                  <div className="mt-1 font-mono text-[11px]">
                    {result.model.validation.length} issue
                    {result.model.validation.length === 1 ? "" : "s"}
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    final: {result.model.finalSource}
                  </div>
                </div>
                <div className="rounded-lg border border-border/70 p-3">
                  <div className="rule-label">trace id</div>
                  <div className="mt-1 truncate font-mono text-[10px]">
                    {result.traceId}
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    rules v{result.trace.rulesVersion}
                  </div>
                </div>
              </div>

              {result.model.validation.length ? (
                <div className="rounded-xl border border-[var(--warning)]/20 bg-[var(--warning)]/[0.05] p-4">
                  <div className="rule-label mb-2 flex items-center gap-1.5">
                    <Microscope className="size-3" />
                    caught before it reached Maya
                  </div>
                  <ul className="space-y-1">
                    {result.model.validation.map((finding, index) => (
                      <li
                        key={`${finding.code}-${index}`}
                        className="text-[11.5px] leading-relaxed text-foreground/75"
                      >
                        <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--warning)]">
                          {finding.code.replaceAll("_", " ")}
                        </span>{" "}
                        — {finding.message}
                      </li>
                    ))}
                  </ul>
                  {result.model.draft ? (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-[11px] text-muted-foreground">
                        see the rejected draft
                      </summary>
                      <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-background/60 p-3 font-mono text-[10.5px] leading-relaxed text-muted-foreground">
                        {result.model.draft}
                      </pre>
                    </details>
                  ) : null}
                </div>
              ) : null}
            </div>
          </TabsContent>

          <TabsContent value="rules">
            <div className="space-y-1.5">
              {[...result.checkedRules]
                .sort((a, b) => {
                  const rank = { triggered: 0, satisfied: 1, not_applicable: 2 };
                  return rank[a.status] - rank[b.status];
                })
                .map((rule) => {
                  const badge = statusBadge(rule.status);
                  return (
                    <div
                      key={rule.ruleId}
                      className="flex items-center gap-2 border-b border-border/60 py-2 last:border-0"
                    >
                      <span className="w-20 shrink-0 font-mono text-[10px] text-muted-foreground">
                        {rule.ruleId}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[11.5px]">
                        {rule.title}
                      </span>
                      {rule.decision || rule.goal ? (
                        <span className="hidden font-mono text-[9px] text-muted-foreground md:inline">
                          {rule.decision ?? rule.goal}
                        </span>
                      ) : null}
                      <span className="hidden font-mono text-[9px] uppercase tracking-[0.1em] text-muted-foreground sm:inline">
                        {rule.severity}
                      </span>
                      <AnimatedBadge status={badge.status} size="sm" showIcon={false}>
                        {badge.label}
                      </AnimatedBadge>
                    </div>
                  );
                })}
            </div>
            <p className="mt-4 text-[10.5px] text-muted-foreground">
              Rule pack v{result.trace.rulesVersion}. The model never chooses the
              verdict; it can only explain it.
            </p>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
