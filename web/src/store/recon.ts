import { create } from "zustand";
import type { CheckContext, CheckInput, ReconResult } from "@shared/core/types";
import { demoScenario } from "@/lib/api";

export type ScenarioKey = "friday" | "billing" | "approval";

export interface FormState {
  question: string;
  proposedAction: string;
  dayOfWeek: NonNullable<CheckContext["dayOfWeek"]>;
  environment: NonNullable<CheckContext["environment"]>;
  scenario: ScenarioKey;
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
        form.scenario === "friday"
          ? "Maya has a train to catch. The fix is genuinely small."
          : undefined,
    },
  };
}

export function formFromInput(
  input: CheckInput,
  scenario: ScenarioKey,
): FormState {
  return {
    question: input.question,
    proposedAction: input.proposedAction ?? "",
    dayOfWeek: input.context?.dayOfWeek ?? "friday",
    environment: input.context?.environment ?? "production",
    scenario,
  };
}

export const useReconStore = create<ReconStore>((set) => ({
  form: formFromInput(demoScenario, "friday"),
  result: null,
  selectedTraceId: null,
  setQuestion: (question) =>
    set((state) => ({ form: { ...state.form, question } })),
  setProposedAction: (proposedAction) =>
    set((state) => ({ form: { ...state.form, proposedAction } })),
  setDayOfWeek: (dayOfWeek) =>
    set((state) => ({ form: { ...state.form, dayOfWeek } })),
  setEnvironment: (environment) =>
    set((state) => ({ form: { ...state.form, environment } })),
  loadScenario: (input, scenario) =>
    set({
      form: formFromInput(input, scenario),
      result: null,
      selectedTraceId: null,
    }),
  setResult: (result) =>
    set({ result, selectedTraceId: result.traceId }),
  selectTrace: (selectedTraceId) => set({ selectedTraceId }),
}));
