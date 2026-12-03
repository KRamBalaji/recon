import { create } from "zustand";
import type { CheckContext, CheckInput, ReconResult } from "@shared/core/types";
import { demoScenario } from "@/lib/api";

export type ScenarioKey = "friday" | "billing" | "approval";

type FormOverrides = Omit<CheckContext, "dayOfWeek" | "environment" | "note">;

export interface FormState {
  question: string;
  proposedAction: string;
  dayOfWeek: NonNullable<CheckContext["dayOfWeek"]>;
  environment: NonNullable<CheckContext["environment"]>;
  scenario: ScenarioKey;
  /** Context carried by a loaded trace, e.g. a recorded on-call sign-off. */
  overrides: FormOverrides;
  note?: string;
}

interface ReconStore {
  form: FormState;
  result: ReconResult | null;
  selectedTraceId: string | null;
  setQuestion: (question: string) => void;
  setProposedAction: (proposedAction: string) => void;
  setDayOfWeek: (day: FormState["dayOfWeek"]) => void;
  setEnvironment: (environment: FormState["environment"]) => void;
  loadScenario: (input: CheckInput, scenario: ScenarioKey) => void;
  setResult: (result: ReconResult) => void;
  loadResult: (result: ReconResult, scenario: ScenarioKey) => void;
  selectTrace: (traceId: string | null) => void;
}

export function formToInput(form: FormState): CheckInput {
  return {
    question: form.question.trim(),
    proposedAction: form.proposedAction.trim() || undefined,
    user: {
      name: "Maya Chen",
      role: "Product engineer",
      tenureDays: 11,
    },
    context: {
      dayOfWeek: form.dayOfWeek,
      environment: form.environment,
      note:
        form.note ??
        (form.scenario === "friday"
          ? "Maya has a train to catch. The fix is genuinely small."
          : undefined),
      ...form.overrides,
    },
  };
}

export function formFromInput(
  input: CheckInput,
  scenario: ScenarioKey,
): FormState {
  const { dayOfWeek, environment, note, ...overrides } = input.context ?? {};
  return {
    question: input.question,
    proposedAction: input.proposedAction ?? "",
    dayOfWeek: dayOfWeek ?? "friday",
    environment: environment ?? "production",
    scenario,
    overrides,
    note,
  };
}

/** Editing the visible request invalidates any hidden context from a trace. */
function edited(form: FormState, patch: Partial<FormState>): FormState {
  return { ...form, ...patch, overrides: {}, note: undefined };
}

const clearResult = { result: null, selectedTraceId: null } as const;

export const useReconStore = create<ReconStore>((set) => ({
  form: formFromInput(demoScenario, "friday"),
  result: null,
  selectedTraceId: null,
  // A verdict is only valid for the exact request that produced it. Clear the
  // old result as soon as the form changes so the request panel and the answer
  // can never disagree.
  setQuestion: (question) =>
    set((state) => ({
      form: edited(state.form, { question }),
      ...clearResult,
    })),
  setProposedAction: (proposedAction) =>
    set((state) => ({
      form: edited(state.form, { proposedAction }),
      ...clearResult,
    })),
  setDayOfWeek: (dayOfWeek) =>
    set((state) => ({
      form: edited(state.form, { dayOfWeek }),
      ...clearResult,
    })),
  setEnvironment: (environment) =>
    set((state) => ({
      form: edited(state.form, { environment }),
      ...clearResult,
    })),
  loadScenario: (input, scenario) =>
    set({
      form: formFromInput(input, scenario),
      ...clearResult,
    }),
  setResult: (result) =>
    set({ result, selectedTraceId: result.traceId }),
  // Used when a result is loaded from the audit log or after the sign-off
  // simulation changes the proposal. Keep the form in sync with the trace.
  loadResult: (result, scenario) =>
    set({
      form: formFromInput(result.input, scenario),
      result,
      selectedTraceId: result.traceId,
    }),
  selectTrace: (selectedTraceId) => set({ selectedTraceId }),
}));
