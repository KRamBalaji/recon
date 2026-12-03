import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ShieldCheck, WifiOff } from "lucide-react";
import type { CheckInput, Outcome, ReconResult } from "@shared/core/types";
import { Header, SystemNote } from "@/components/recon/Chrome";
import { RequestPanel } from "@/components/recon/RequestPanel";
import { VerdictPanel } from "@/components/recon/VerdictPanel";
import { EvidencePanel } from "@/components/recon/EvidencePanel";
import { AuditPanel, ControlLoop } from "@/components/recon/AuditPanel";
import { Card, CardContent } from "@/components/motion/card";
import { Loader } from "@/components/motion/loader";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import {
  aiApprovalScenario,
  api,
  billingScenario,
  demoScenario,
  signoffFollowup,
} from "@/lib/api";
import { formToInput, useReconStore, type ScenarioKey } from "@/store/recon";

const scenarios: Record<ScenarioKey, typeof demoScenario> = {
  friday: demoScenario,
  billing: billingScenario,
  approval: aiApprovalScenario,
};

function scenarioForInput(input: CheckInput): ScenarioKey {
  if (input.question === billingScenario.question) return "billing";
  if (input.question === aiApprovalScenario.question) return "approval";
  return "friday";
}

function errorMessage(error: unknown): string | null {
  if (!error) return null;
  return error instanceof Error ? error.message : String(error);
}

function LoadingPanel({ note }: { note: string }) {
  return (
    <Card className="min-h-[36rem] border-border-strong/70">
      <CardContent className="flex min-h-[36rem] flex-col items-center justify-center gap-5 py-20 text-center">
        <div className="grid size-16 place-items-center rounded-full border border-border-strong bg-secondary/50">
          <Loader variant="ascii-braille" size={22} speed={0.9} />
        </div>
        <div>
          <AnimatedBadge status="loading" size="sm">
            checking
          </AnimatedBadge>
          <h2 className="mt-3 text-[20px] font-semibold tracking-[-0.03em]">
            Reading the handbook before answering
          </h2>
          <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-relaxed text-muted-foreground">
            {note}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
          <span>retrieve</span>
          <ArrowDown className="size-3" />
          <span>evaluate rules</span>
          <ArrowDown className="size-3" />
          <span>draft</span>
          <ArrowDown className="size-3" />
          <span>validate</span>
        </div>
      </CardContent>
    </Card>
  );
}

export default function App() {
  const queryClient = useQueryClient();
  const autoRan = useRef(false);
  const {
    form,
    result,
    selectedTraceId,
    setQuestion,
    setProposedAction,
    setDayOfWeek,
    setEnvironment,
    loadScenario,
    loadResult,
    setResult,
    selectTrace,
  } = useReconStore();

  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: api.health,
    refetchInterval: 30_000,
  });

  const tracesQuery = useQuery({
    queryKey: ["traces"],
    queryFn: api.traces,
  });

  const checkMutation = useMutation({
    mutationFn: api.check,
    onSuccess: (next: ReconResult) => {
      setResult(next);
      void queryClient.invalidateQueries({ queryKey: ["traces"] });
      void queryClient.invalidateQueries({ queryKey: ["health"] });
    },
  });

  const signoffMutation = useMutation({
    mutationFn: async (current: ReconResult) => {
      const next = await api.check(signoffFollowup(current));
      try {
        await api.recordOutcome(
          current.traceId,
          "signoff_received",
          "On-call engineer recorded /oncall approve for this change.",
          "Nora Patel (on-call)",
        );
      } catch {
        // The re-check matters more than the audit label; do not lose it.
      }
      return next;
    },
    onSuccess: (next) => {
      loadResult(next, form.scenario);
      void queryClient.invalidateQueries({ queryKey: ["traces"] });
      void queryClient.invalidateQueries({ queryKey: ["health"] });
    },
  });

  const outcomeMutation = useMutation({
    mutationFn: ({
      traceId,
      kind,
    }: {
      traceId: string;
      kind: Outcome["kind"];
    }) =>
      api.recordOutcome(
        traceId,
        kind,
        kind === "escalated"
          ? "Escalated to the engineering manager after the guardrail check."
          : "Maya decided not to proceed as described.",
        "Maya Chen",
      ),
    onSuccess: (updated) => {
      setResult(updated);
      void queryClient.invalidateQueries({ queryKey: ["traces"] });
    },
  });

  const loadMutation = useMutation({
    mutationFn: api.trace,
    onSuccess: (loaded) =>
      loadResult(loaded, scenarioForInput(loaded.input)),
  });

  useEffect(() => {
    if (autoRan.current) return;
    autoRan.current = true;
    checkMutation.mutate(demoScenario);
    // The demo should be on screen the first time someone opens the console.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runCurrent = () => {
    const input = formToInput(form);
    if (input.question.length < 3) return;
    checkMutation.mutate(input);
  };

  const runScenario = (key: ScenarioKey) => {
    const input = scenarios[key];
    loadScenario(input, key);
    checkMutation.mutate(input);
  };

  const resetDemo = () => {
    loadScenario(demoScenario, "friday");
    checkMutation.mutate(demoScenario);
  };

  const onSelectTrace = (traceId: string) => {
    if (traceId === result?.traceId) return;
    selectTrace(traceId);
    loadMutation.mutate(traceId);
  };

  const running = checkMutation.isPending || signoffMutation.isPending;
  const error =
    errorMessage(checkMutation.error) ??
    errorMessage(signoffMutation.error) ??
    errorMessage(loadMutation.error) ??
    errorMessage(outcomeMutation.error);

  // The button advertises ⌘/Ctrl + Enter; make the shortcut real.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key !== "Enter") return;
      event.preventDefault();
      if (running) return;
      const input = formToInput(form);
      if (input.question.length < 3) return;
      checkMutation.mutate(input);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [form, running, checkMutation]);

  return (
    <div className="min-h-screen bg-background recon-grid">
      <Header
        health={healthQuery.data}
        healthError={healthQuery.isError}
      />

      <main className="mx-auto max-w-[1580px] px-3 pb-16 pt-5 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-border/70 pb-5">
          <div>
            <div className="rule-label mb-2 flex items-center gap-2">
              <ShieldCheck className="size-3.5 text-[var(--success)]" />
              Guardrails · Northwind engineering
            </div>
            <h1 className="max-w-3xl text-[24px] font-semibold leading-[1.08] tracking-[-0.045em] sm:text-[31px]">
              The assistant can be confident.
              <br />
              <span className="text-muted-foreground">The policy still gets the final word.</span>
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {healthQuery.isError ? (
              <AnimatedBadge status="danger" size="sm">
                <WifiOff className="size-3" />
                API offline
              </AnimatedBadge>
            ) : (
              <AnimatedBadge status="success" size="sm">
                local audit on
              </AnimatedBadge>
            )}
            <span className="hidden max-w-[16rem] text-right text-[10.5px] leading-relaxed text-muted-foreground sm:block">
              A deterministic policy layer around the model — not another
              prompt asking it to behave.
            </span>
          </div>
        </div>

        <SystemNote health={healthQuery.data} />

        <div className="mt-5 grid grid-cols-12 gap-4 lg:gap-5">
          <aside className="col-span-12 space-y-4 xl:col-span-4">
            <RequestPanel
              form={form}
              running={running}
              error={error}
              onChangeQuestion={setQuestion}
              onChangeAction={setProposedAction}
              onChangeDay={setDayOfWeek}
              onChangeEnvironment={setEnvironment}
              onScenario={runScenario}
              onSubmit={runCurrent}
              onReset={resetDemo}
            />
            <ControlLoop />
            <AuditPanel
              traces={tracesQuery.data ?? []}
              currentId={selectedTraceId ?? undefined}
              loading={tracesQuery.isLoading}
              onSelect={onSelectTrace}
            />
          </aside>

          <section className="col-span-12 space-y-4 xl:col-span-8">
            {result ? (
              <>
                <VerdictPanel
                  key={result.traceId}
                  result={result}
                  health={healthQuery.data}
                  simulating={signoffMutation.isPending}
                  onSimulate={() => signoffMutation.mutate(result)}
                  onOutcome={(kind) =>
                    outcomeMutation.mutate({ traceId: result.traceId, kind })
                  }
                />
                <EvidencePanel result={result} />
              </>
            ) : (
              <LoadingPanel
                note={
                  running
                    ? "Recon is matching Maya's request to Northwind's release, on-call, and AI-usage pages."
                    : error ?? "Ask a question to run the guardrail loop."
                }
              />
            )}
          </section>
        </div>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-4 text-[10px] text-muted-foreground">
          <span>
            Recon · a take-home prototype. Northwind's handbook and policy pack
            are invented for this demo.
          </span>
          <span className="font-mono">
            {healthQuery.data
              ? `${healthQuery.data.knowledge.docs} pages · ${healthQuery.data.rules.count} rules · ${healthQuery.data.traces} traces`
              : "waiting for api"}
          </span>
        </footer>
      </main>
    </div>
  );
}
