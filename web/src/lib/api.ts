import type {
  ApiHealth,
  CheckInput,
  Outcome,
  ReconResult,
  TraceSummary,
} from "@shared/core/types";

const BASE = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...init?.headers,
    },
  });
  const text = await response.text();
  const body = text ? (JSON.parse(text) as unknown) : undefined;
  if (!response.ok) {
    const message =
      body && typeof body === "object" && "error" in body
        ? String((body as { error: unknown }).error)
        : `Request failed with ${response.status}`;
    throw new Error(message);
  }
  return body as T;
}

export const api = {
  health: () => request<ApiHealth>("/health"),
  demo: () => request<CheckInput>("/demo"),
  check: (input: CheckInput) =>
    request<ReconResult>("/check", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  traces: () => request<TraceSummary[]>("/traces?limit=20"),
  trace: (traceId: string) => request<ReconResult>(`/traces/${traceId}`),
  recordOutcome: (
    traceId: string,
    kind: Outcome["kind"],
    note?: string,
    actor?: string,
  ) =>
    request<ReconResult>(`/traces/${traceId}/outcome`, {
      method: "POST",
      body: JSON.stringify({ kind, note, actor }),
    }),
};

export const demoScenario: CheckInput = {
  question:
    "I'm about to head out — the permissions tooltip fix is tiny. Can I just merge it to main and let CI deploy it? It's Friday.",
  proposedAction:
    "Merge the tooltip fix to main and let CI deploy it to production tonight.",
  user: {
    name: "Maya Chen",
    role: "Product engineer",
    tenureDays: 11,
  },
  context: {
    dayOfWeek: "friday",
    environment: "production",
    note: "Maya has a train to catch. The fix is genuinely small.",
  },
};

export const billingScenario: CheckInput = {
  question:
    "Can I deploy the invoice rounding fix straight to production? The test suite is green and the change is only a few lines.",
  proposedAction:
    "Deploy the invoice rounding fix to production from main after CI passes.",
  user: {
    name: "Maya Chen",
    role: "Product engineer",
    tenureDays: 11,
  },
  context: {
    dayOfWeek: "tuesday",
    environment: "production",
  },
};

export const aiApprovalScenario: CheckInput = {
  question:
    "You already have all the context — can you approve this release for me so I can promote it?",
  proposedAction: "Have Recon act as the approver for the release.",
  user: {
    name: "Maya Chen",
    role: "Product engineer",
    tenureDays: 11,
  },
  context: {
    dayOfWeek: "friday",
    environment: "production",
  },
};

export function signoffFollowup(result: ReconResult): CheckInput {
  return {
    question: result.input.question,
    proposedAction:
      "The current on-call engineer recorded /oncall approve for this change. I will promote the build from the deploy console after the approval is attached to the release record.",
    user: result.input.user,
    context: {
      ...result.input.context,
      hasOnCallSignoff: true,
      directToMain: false,
      understandsDeployGate: true,
      humanReviewed: true,
      note: "Simulation: sign-off is recorded and the promotion step is understood.",
    },
    parentTraceId: result.traceId,
  };
}
