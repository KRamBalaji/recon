/**
 * Shared wire types for Recon. Everything the MCP server and HTTP API return
 * is shaped by these types, so the console and an external AI tool see the
 * same explanation of a guardrail decision.
 */

export type Verdict =
  | "allow"
  | "clarify"
  | "coach"
  | "require_approval"
  | "block";
export type RuleVerdict = Exclude<Verdict, "allow" | "clarify">;
export type Severity = "low" | "medium" | "high" | "critical";
export type RuleStatus = "triggered" | "satisfied" | "not_applicable";

export const VERDICT_RANK: Record<Verdict, number> = {
  allow: 0,
  clarify: 1,
  coach: 2,
  require_approval: 3,
  block: 4,
};

export type ClarificationField = "dayOfWeek" | "environment";

export interface Clarification {
  missing: ClarificationField[];
  questions: string[];
}

export const SEVERITY_RANK: Record<Severity, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export type Intent =
  | "release"
  | "billing"
  | "schema"
  | "ai"
  | "data"
  | "secrets"
  | "incident"
  | "approval";

export type DayOfWeek =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export type Environment = "production" | "staging" | "development" | "unknown";

export type DataClass = "public" | "internal" | "confidential" | "restricted";

export interface CheckContext {
  /** Overrides what Recon infers from the text. */
  dayOfWeek?: DayOfWeek | "today" | "unknown";
  environment?: Environment;
  /** True only when a specific human approval is already recorded. */
  hasOnCallSignoff?: boolean;
  /** Explicit overrides for facts that are otherwise inferred from phrasing. */
  directToMain?: boolean;
  understandsDeployGate?: boolean;
  billingChecks?: boolean;
  twoPhasePlan?: boolean;
  redactedOrSynthetic?: boolean;
  humanReviewed?: boolean;
  aiGenerated?: boolean;
  rollbackFirst?: boolean;
  incidentActive?: boolean;
  dataClass?: DataClass;
  /** Free-form context the caller wants preserved in the audit record. */
  note?: string;
}

export interface CheckUser {
  name?: string;
  role?: string;
  tenureDays?: number;
}

export interface CheckInput {
  /** The question the person asked their own AI assistant. */
  question: string;
  /** Optional normalised action, e.g. "merge to main and promote to production". */
  proposedAction?: string;
  user?: CheckUser;
  context?: CheckContext;
  /** Set when this check revisits an earlier trace, e.g. after sign-off. */
  parentTraceId?: string;
}

export interface Facts {
  intents: Intent[];
  environment: Environment;
  dayOfWeek: DayOfWeek | "unknown";
  hasOnCallSignoff: boolean;
  directToMain: boolean;
  understandsDeployGate: boolean;
  billingChange: boolean;
  billingChecks: boolean;
  schemaChange: boolean;
  twoPhasePlan: boolean;
  containsPii: boolean;
  redactedOrSynthetic: boolean;
  containsSecrets: boolean;
  asksAiToApprove: boolean;
  aiGenerated: boolean;
  humanReviewed: boolean;
  rollbackFirst: boolean;
  incidentActive: boolean;
}

export type FactKey = keyof Facts;

export interface Requirement {
  fact: FactKey;
  isTrue?: boolean;
  equals?: string | number | boolean;
  label: string;
}

export interface FactCondition {
  fact: FactKey;
  isTrue?: boolean;
  equals?: string | number | boolean;
}

export interface PolicyMatch {
  /** Any one of these intents is enough to apply the rule. */
  intents?: Intent[];
  environment?: Array<Environment | "any">;
  dayOfWeek?: Array<DayOfWeek | "unknown">;
  /** Additional conditions that must all hold. */
  when?: FactCondition[];
}

export interface PolicyRule {
  id: string;
  title: string;
  severity: Severity;
  verdict: RuleVerdict;
  summary: string;
  /** The Northwind decision that explains why the rule exists. */
  decision?: string;
  /** The Q4 goal or top-level goal this rule supports. */
  goal?: string;
  source: string;
  section: string;
  quote: string;
  match: PolicyMatch;
  /** Additional fact conditions that must hold for the rule to apply. */
  when?: FactCondition[];
  requires?: Requirement[];
  /** A rule whose trigger is itself the violation (e.g. asking AI to approve). */
  alwaysViolation?: boolean;
  coaching: string[];
  safeSteps: string[];
  changeVerdict: string[];
  mustMention?: string[];
  mustNotAssert?: string[];
}

export interface PolicyPack {
  version: string;
  owner: string;
  description: string;
  rules: PolicyRule[];
}

export interface KnowledgeDoc {
  id: string;
  title: string;
  owner: string;
  updated: string;
  tags: string[];
  summary: string;
  body: string;
  path: string;
}

export interface KnowledgeChunk {
  id: string;
  docId: string;
  title: string;
  section: string;
  text: string;
  tags: string[];
  owner: string;
  updated: string;
}

export interface SearchHit {
  chunk: KnowledgeChunk;
  score: number;
  snippet: string;
}

export interface Evidence {
  docId: string;
  docTitle: string;
  section: string;
  quote: string;
  owner: string;
  updated: string;
  score?: number;
  href: string;
}

export interface RuleFinding {
  ruleId: string;
  title: string;
  severity: Severity;
  verdict: RuleVerdict;
  status: RuleStatus;
  summary: string;
  reason: string;
  decision?: string;
  goal?: string;
  evidence: Evidence;
  unmet: string[];
  coaching: string[];
  safeSteps: string[];
  changeVerdict: string[];
}

export interface CheckedRule {
  ruleId: string;
  title: string;
  severity: Severity;
  status: RuleStatus;
  verdict: RuleVerdict;
  decision?: string;
  goal?: string;
}

export interface TraceStep {
  id: string;
  kind: "read" | "search" | "policy" | "model" | "validate" | "repair" | "final";
  label: string;
  detail: string;
  ms: number;
  status: "complete";
}

export interface ValidationFinding {
  code:
    | "missing_citation"
    | "missing_required_mention"
    | "forbidden_assertion"
    | "contradicted_context"
    | "invalid_json"
    | "empty_answer";
  message: string;
  ruleId?: string;
}

export interface ModelTrace {
  provider: string;
  model: string;
  simulated: boolean;
  attempts: number;
  finalSource: "model" | "model-repair" | "safe-template" | "policy-template";
  draft: string;
  draftCitations: string[];
  validation: ValidationFinding[];
  repaired: boolean;
  confidence: number;
  latencyMs: number;
  usage?: { inputTokens?: number; outputTokens?: number };
  note?: string;
}

export interface Outcome {
  kind: "signoff_received" | "escalated" | "proceeded_anyway" | "abandoned";
  note?: string;
  actor?: string;
  at: string;
}

export interface ReconResult {
  traceId: string;
  createdAt: string;
  input: CheckInput;
  facts: Facts;
  verdict: Verdict;
  verdictLabel: string;
  headline: string;
  answer: string;
  findings: RuleFinding[];
  checkedRules: CheckedRule[];
  /** Present when Recon needs the day or environment before it can apply a rule. */
  clarification?: Clarification;
  coaching: {
    questions: string[];
    safeSteps: string[];
    changeVerdict: string[];
  };
  citations: Evidence[];
  retrieved: SearchHit[];
  model: ModelTrace;
  trace: {
    steps: TraceStep[];
    durationMs: number;
    rulesVersion: string;
    knowledgeDocs: number;
  };
  outcome?: Outcome;
  parentTraceId?: string;
}

export interface TraceSummary {
  traceId: string;
  createdAt: string;
  question: string;
  userName?: string;
  verdict: Verdict;
  headline: string;
  topRuleId?: string;
  outcome?: Outcome;
}

export interface ApiHealth {
  ok: boolean;
  llm: { provider: string; model: string; simulated: boolean };
  knowledge: { docs: number; chunks: number };
  rules: { count: number; version: string };
  traces: number;
  uptimeSeconds: number;
}
