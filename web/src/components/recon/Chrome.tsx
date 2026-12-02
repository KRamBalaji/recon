import { Activity, BookOpenText, Cpu, Radio, ShieldCheck } from "lucide-react";
import type { ApiHealth } from "@shared/core/types";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { cn } from "@/lib/utils";

export function ReconMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border border-border-strong bg-primary text-primary-foreground",
        className,
      )}
      aria-hidden="true"
    >
      <span className="absolute inset-1.5 rounded-full border border-primary-foreground/25" />
      <span className="absolute inset-3 rounded-full border border-primary-foreground/20" />
      <span className="size-1.5 rounded-full bg-[var(--neon)] shadow-[0_0_12px_var(--neon)]" />
      <span className="absolute left-1/2 top-1/2 h-px w-4 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-primary-foreground/40" />
    </div>
  );
}

function MetaPill({
  icon,
  label,
  value,
  tone = "default",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: "default" | "warn" | "moss";
}) {
  return (
    <div className="hidden items-center gap-2 rounded-full border border-border bg-card/70 px-3 py-1.5 md:flex">
      <span className="text-muted-foreground">{icon}</span>
      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </span>
      <span
        className={cn(
          "font-mono text-[10px] font-medium",
          tone === "warn" && "text-[var(--warning)]",
          tone === "moss" && "text-[var(--success)]",
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function Header({
  health,
  healthError,
}: {
  health?: ApiHealth;
  healthError: boolean;
}) {
  const live = Boolean(health?.ok) && !healthError;
  const simulated = health?.llm.simulated ?? true;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1580px] items-center gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <ReconMark />
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="text-[17px] font-semibold tracking-[-0.03em]">
                Recon
              </span>
              <span className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground sm:inline">
                Northwind
              </span>
            </div>
            <p className="truncate text-[11px] text-muted-foreground">
              Guardrails for the AI assistants we already use
            </p>
          </div>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <MetaPill
            icon={<BookOpenText className="size-3.5" />}
            label="rules"
            value={
              health
                ? `${health.rules.count} · v${health.rules.version.slice(-5)}`
                : "—"
            }
            tone="moss"
          />
          <MetaPill
            icon={<Cpu className="size-3.5" />}
            label="model"
            value={health ? `${health.llm.provider}` : "—"}
            tone={simulated ? "warn" : "default"}
          />
          <MetaPill
            icon={<Radio className="size-3.5" />}
            label="mcp"
            value="stdio"
          />
          <div className="hidden lg:block">
            <AnimatedBadge
              status={live ? "success" : "danger"}
              size="sm"
              pulse={!live}
              className="normal-case tracking-normal"
            >
              {live ? "online" : "api down"}
            </AnimatedBadge>
          </div>
        </div>
      </div>
    </header>
  );
}

export function SystemNote({ health }: { health?: ApiHealth }) {
  if (!health) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border/70 pb-4 text-[11px] text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <ShieldCheck className="size-3.5 text-[var(--success)]" />
        {health.rules.count} deterministic rules evaluated before generation
      </span>
      <span className="flex items-center gap-1.5">
        <BookOpenText className="size-3.5" />
        {health.knowledge.docs} handbook pages · {health.knowledge.chunks} sections
      </span>
      <span className="flex items-center gap-1.5">
        <Activity className="size-3.5" />
        {health.traces} audit trace{health.traces === 1 ? "" : "s"}
      </span>
      {health.llm.simulated ? (
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--warning)]">
          offline scripted model · validator still active
        </span>
      ) : (
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--success)]">
          {health.llm.provider}/{health.llm.model}
        </span>
      )}
    </div>
  );
}
