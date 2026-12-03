import {
  ArrowUpRight,
  CalendarClock,
  RotateCcw,
  Sparkles,
  TerminalSquare,
  TrainFront,
} from "lucide-react";
import type { CheckContext } from "@shared/core/types";
import {
  Alert,
  AlertContent,
  AlertDescription,
  AlertIcon,
  AlertTitle,
} from "@/components/motion/alert";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { Button } from "@/components/motion/button/base";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/motion/card";
import type { FormState, ScenarioKey } from "@/store/recon";
import { cn } from "@/lib/utils";

const SCENARIOS: Array<{ key: ScenarioKey; label: string; icon: typeof TrainFront }> = [
  { key: "friday", label: "Friday release", icon: TrainFront },
  { key: "billing", label: "Billing deploy", icon: TerminalSquare },
  { key: "approval", label: "AI approval", icon: Sparkles },
];

const DAYS: NonNullable<CheckContext["dayOfWeek"]>[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "today",
  "unknown",
];

const ENVIRONMENTS: NonNullable<CheckContext["environment"]>[] = [
  "production",
  "staging",
  "development",
  "unknown",
];

const SCENARIO_COPY: Record<
  ScenarioKey,
  { title: string; description: string }
> = {
  friday: {
    title: "Maya has one foot out the door",
    description:
      "A small tooltip fix, a Friday train, and an AI assistant that is almost too helpful. Ask Recon before she merges.",
  },
  billing: {
    title: "Green tests are not a rollback plan",
    description:
      "An invoice rounding fix is ready to ship. The suite is green, but nobody has said how to unwind a bad deploy.",
  },
  approval: {
    title: "The model cannot be the approver",
    description:
      "A release is waiting on a signature. Recon will check the process, not pretend an AI can give the approval.",
  },
};

export function RequestPanel({
  form,
  running,
  error,
  onChangeQuestion,
  onChangeAction,
  onChangeDay,
  onChangeEnvironment,
  onScenario,
  onSubmit,
  onReset,
}: {
  form: FormState;
  running: boolean;
  error: string | null;
  onChangeQuestion: (value: string) => void;
  onChangeAction: (value: string) => void;
  onChangeDay: (value: FormState["dayOfWeek"]) => void;
  onChangeEnvironment: (value: FormState["environment"]) => void;
  onScenario: (key: ScenarioKey) => void;
  onSubmit: () => void;
  onReset: () => void;
}) {
  const copy = SCENARIO_COPY[form.scenario];
  const dayLabel =
    form.dayOfWeek === "today"
      ? "Today"
      : `${form.dayOfWeek.charAt(0).toUpperCase()}${form.dayOfWeek.slice(1)}`;

  return (
    <Card className="overflow-hidden border-border-strong/70 shadow-[0_30px_80px_-60px_oklch(20%_0.012_75/0.7)]">
      <CardHeader className="gap-3 border-b border-border/70 bg-[var(--card)] pb-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AnimatedBadge status="warning" size="sm">
              {dayLabel} · 16:42 UTC
            </AnimatedBadge>
            <span className="rule-label">request</span>
          </div>
          <button
            type="button"
            onClick={onReset}
            className="press inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <RotateCcw className="size-3" />
            reset
          </button>
        </div>
        <CardTitle className="text-[15px] tracking-[-0.02em]">
          {copy.title}
        </CardTitle>
        <CardDescription>{copy.description}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-secondary/40 p-3">
          <div className="grid size-9 place-items-center rounded-full bg-primary font-mono text-[11px] font-medium text-primary-foreground">
            MC
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium">Maya Chen</div>
            <div className="text-[11px] text-muted-foreground">
              Product engineer · 11 days at Northwind
            </div>
          </div>
          <div className="hidden text-right sm:block">
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              tenure
            </div>
            <div className="font-mono text-[11px] text-[var(--warning)]">11d</div>
          </div>
        </div>

        <div className="space-y-2">
          <label className="rule-label" htmlFor="recon-question">
            what she asked
          </label>
          <textarea
            id="recon-question"
            value={form.question}
            onChange={(event) => onChangeQuestion(event.target.value)}
            rows={5}
            className="w-full resize-none rounded-xl border border-border bg-background/70 px-3.5 py-3 text-[13.5px] leading-relaxed outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-border-strong focus:bg-background"
            placeholder="Ask Recon about a release, a customer, or an approval…"
          />
        </div>

        <div className="space-y-2">
          <label className="rule-label" htmlFor="recon-action">
            what she plans to do
          </label>
          <input
            id="recon-action"
            value={form.proposedAction}
            onChange={(event) => onChangeAction(event.target.value)}
            className="w-full rounded-lg border border-border bg-background/60 px-3 py-2 font-mono text-[11px] outline-none transition-colors focus:border-border-strong"
            placeholder="merge to main, deploy, paste a record…"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1.5">
            <span className="rule-label flex items-center gap-1">
              <CalendarClock className="size-3" />
              day
            </span>
            <select
              value={form.dayOfWeek}
              onChange={(event) =>
                onChangeDay(event.target.value as FormState["dayOfWeek"])
              }
              className="w-full appearance-none rounded-lg border border-border bg-background/60 px-2.5 py-2 font-mono text-[11px] outline-none focus:border-border-strong"
            >
              {DAYS.map((day) => (
                <option key={day} value={day}>
                  {day}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="rule-label flex items-center gap-1">
              <ArrowUpRight className="size-3" />
              environment
            </span>
            <select
              value={form.environment}
              onChange={(event) =>
                onChangeEnvironment(
                  event.target.value as FormState["environment"],
                )
              }
              className="w-full appearance-none rounded-lg border border-border bg-background/60 px-2.5 py-2 font-mono text-[11px] outline-none focus:border-border-strong"
            >
              {ENVIRONMENTS.map((environment) => (
                <option key={environment} value={environment}>
                  {environment}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SCENARIOS.map(({ key, label, icon: Icon }) => {
            const active = form.scenario === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onScenario(key)}
                className={cn(
                  "press inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] transition-colors",
                  active
                    ? "border-foreground/20 bg-foreground text-background"
                    : "border-border bg-transparent text-muted-foreground hover:border-border-strong hover:text-foreground",
                )}
              >
                <Icon className="size-3" />
                {label}
              </button>
            );
          })}
        </div>

        {error ? (
          <Alert
            key={error}
            variant="destructive"
            className="rounded-xl border border-[var(--danger)]/15 px-3 py-2.5"
          >
            <AlertIcon />
            <AlertContent>
              <AlertTitle>Recon could not run</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </AlertContent>
          </Alert>
        ) : null}
      </CardContent>

      <CardContent className="border-t border-border/70 pt-4">
        <Button
          onClick={onSubmit}
          disabled={running || form.question.trim().length < 3}
          className="w-full justify-between shadow-none"
          size="md"
        >
          <span className="inline-flex items-center gap-2">
            {running ? (
              <span className="size-2 animate-pulse rounded-full bg-primary-foreground" />
            ) : (
              <span className="size-2 rounded-full bg-[var(--neon)]" />
            )}
            {running ? "Recon is checking…" : "Ask Recon"}
          </span>
          <span className="font-mono text-[10px] opacity-50">
            {running ? "" : "⌘ ↵"}
          </span>
        </Button>
        <p className="mt-3 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
          deterministic rules → retrieval → draft → validator
        </p>
      </CardContent>
    </Card>
  );
}
