import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import type {
  Outcome,
  ReconResult,
  TraceSummary,
} from "./types.js";

type TraceEvent =
  | { type: "trace"; result: ReconResult }
  | { type: "outcome"; traceId: string; outcome: Outcome };

function isTraceEvent(value: unknown): value is TraceEvent {
  if (!value || typeof value !== "object") return false;
  const type = (value as { type?: unknown }).type;
  return type === "trace" || type === "outcome";
}

/**
 * A deliberately small audit log. Every check and every later outcome is
 * appended as one JSON line, so a person can open the file or `jq` it without
 * running Recon. The in-memory index is rebuilt at boot.
 */
export class TraceStore {
  private readonly filePath: string;
  private loaded = false;
  private traces = new Map<string, ReconResult>();
  private order: string[] = [];

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = await readFile(this.filePath, "utf8");
      for (const line of raw.split("\n")) {
        if (!line.trim()) continue;
        try {
          const event: unknown = JSON.parse(line);
          if (!isTraceEvent(event)) continue;
          if (event.type === "trace") {
            this.traces.set(event.result.traceId, event.result);
            this.order.push(event.result.traceId);
          } else {
            const existing = this.traces.get(event.traceId);
            if (existing) {
              this.traces.set(event.traceId, {
                ...existing,
                outcome: event.outcome,
              });
            }
          }
        } catch {
          // A half-written line should not stop Recon from booting.
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }

  private async append(event: TraceEvent): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await appendFile(this.filePath, `${JSON.stringify(event)}\n`, "utf8");
  }

  async save(result: ReconResult): Promise<ReconResult> {
    await this.ensureLoaded();
    this.traces.set(result.traceId, result);
    this.order.push(result.traceId);
    await this.append({ type: "trace", result });
    return result;
  }

  async get(traceId: string): Promise<ReconResult | undefined> {
    await this.ensureLoaded();
    return this.traces.get(traceId);
  }

  async recordOutcome(
    traceId: string,
    kind: Outcome["kind"],
    note?: string,
    actor?: string,
  ): Promise<ReconResult | undefined> {
    await this.ensureLoaded();
    const existing = this.traces.get(traceId);
    if (!existing) return undefined;
    const outcome: Outcome = {
      kind,
      note,
      actor,
      at: new Date().toISOString(),
    };
    const updated = { ...existing, outcome };
    this.traces.set(traceId, updated);
    await this.append({ type: "outcome", traceId, outcome });
    return updated;
  }

  async list(limit = 20): Promise<TraceSummary[]> {
    await this.ensureLoaded();
    return this.order
      .slice()
      .reverse()
      .map((traceId) => this.traces.get(traceId))
      .filter((trace): trace is ReconResult => Boolean(trace))
      .slice(0, limit)
      .map((trace) => ({
        traceId: trace.traceId,
        createdAt: trace.createdAt,
        question: trace.input.question,
        userName: trace.input.user?.name,
        verdict: trace.verdict,
        headline: trace.headline,
        topRuleId: trace.findings.find((finding) => finding.status === "triggered")
          ?.ruleId,
        outcome: trace.outcome,
      }));
  }

  async count(): Promise<number> {
    await this.ensureLoaded();
    return this.traces.size;
  }
}

const defaultPath = path.resolve(
  process.cwd(),
  process.env.RECON_TRACE_FILE ?? ".recon/traces.jsonl",
);

export const traceStore = new TraceStore(defaultPath);
