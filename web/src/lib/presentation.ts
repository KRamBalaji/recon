import type { Severity, Verdict } from "@shared/core/types";
import type { AnimatedBadgeStatus } from "@/components/motion/animated-badge";

export function verdictStatus(verdict: Verdict): AnimatedBadgeStatus {
  switch (verdict) {
    case "block":
      return "danger";
    case "require_approval":
      return "warning";
    case "coach":
      return "info";
    case "clarify":
      return "info";
    default:
      return "success";
  }
}

export function verdictColor(verdict: Verdict): string {
  switch (verdict) {
    case "block":
      return "text-[var(--danger)]";
    case "require_approval":
      return "text-[var(--warning)]";
    case "coach":
      return "text-[var(--accent)]";
    case "clarify":
      return "text-[var(--accent)]";
    default:
      return "text-[var(--success)]";
  }
}

export function verdictDot(verdict: Verdict): string {
  switch (verdict) {
    case "block":
      return "bg-[var(--danger)]";
    case "require_approval":
      return "bg-[var(--warning)]";
    case "coach":
      return "bg-[var(--accent)]";
    case "clarify":
      return "bg-[var(--accent)]";
    default:
      return "bg-[var(--success)]";
  }
}

export function verdictSoft(verdict: Verdict): string {
  switch (verdict) {
    case "block":
      return "bg-[color-mix(in_oklch,var(--danger)_10%,transparent)]";
    case "require_approval":
      return "bg-[color-mix(in_oklch,var(--warning)_12%,transparent)]";
    case "coach":
      return "bg-[color-mix(in_oklch,var(--accent)_14%,transparent)]";
    case "clarify":
      return "bg-[color-mix(in_oklch,var(--accent)_14%,transparent)]";
    default:
      return "bg-[color-mix(in_oklch,var(--success)_10%,transparent)]";
  }
}

export function severityLabel(severity: Severity): string {
  return severity === "critical" ? "critical" : severity;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function outcomeLabel(kind: string | undefined): string | null {
  if (!kind) return null;
  switch (kind) {
    case "signoff_received":
      return "sign-off recorded";
    case "escalated":
      return "escalated";
    case "proceeded_anyway":
      return "proceeded anyway";
    case "abandoned":
      return "abandoned";
    default:
      return kind.replaceAll("_", " ");
  }
}
