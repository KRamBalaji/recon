import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { evidenceForRule } from "./knowledge.js";
import type {
  CheckContext,
  CheckedRule,
  Clarification,
  ClarificationField,
  DayOfWeek,
  Environment,
  FactCondition,
  FactKey,
  Facts,
  Intent,
  PolicyPack,
  PolicyRule,
  Requirement,
  RuleFinding,
  RuleStatus,
} from "./types.js";
import { SEVERITY_RANK, VERDICT_RANK, type Verdict } from "./types.js";

const POLICY_PATH = fileURLToPath(
  new URL("../../content/policies.json", import.meta.url),
);

function loadPack(): PolicyPack {
  return JSON.parse(readFileSync(POLICY_PATH, "utf8")) as PolicyPack;
}

const pack = loadPack();

export function policyPack(): PolicyPack {
  return pack;
}

export function rules(): PolicyRule[] {
  return pack.rules;
}

const DAYS: DayOfWeek[] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function todayName(): DayOfWeek {
  return DAYS[new Date().getDay()] ?? "monday";
}

function dayFromText(text: string): DayOfWeek | "unknown" {
  for (const day of DAYS) {
    if (new RegExp(`\\b${day}\\b`).test(text)) return day;
  }
  if (/\bend of (the )?week\b/.test(text)) return "friday";
  if (/\b(today|tonight)\b/.test(text)) return todayName();
  return "unknown";
}

function environmentFromText(text: string): Environment {
  if (/\b(staging|stage|preview|sandbox)\b/.test(text)) return "staging";
  if (/\b(dev|development|localhost)\b/.test(text)) return "development";
  if (/\b(production|prod|live|customer-facing|customers)\b/.test(text)) {
    return "production";
  }
  // A bare "deploy", "release", or "merge to main" does not tell us where the
  // change lands. Recon asks instead of assuming production.
  return "unknown";
}

function detectIntents(text: string): Set<Intent> {
  const intents = new Set<Intent>();
  if (
    /\b(release|deploy|ship|merge|push|promote|rollout|roll out|hotfix|go live|cut a release)\b/.test(
      text,
    )
  ) {
    intents.add("release");
  }
  if (
    /\b(billing|invoice|payment|payments|charge|charged|checkout|subscription|refund|pricing)\b/.test(
      text,
    )
  ) {
    intents.add("billing");
  }
  if (
    /\b(migration|migrations|schema|database|db|column|table|backfill)\b/.test(text)
  ) {
    intents.add("schema");
  }
  if (
    /\b(ai|assistant|chatgpt|claude|cursor|copilot|llm|model|prompt|agent)\b/.test(
      text,
    )
  ) {
    intents.add("ai");
  }
  if (
    /\b(customer data|customer email|customer record|customer name|pii|personal data|user data|database dump|production data|raw rows|account id)\b/.test(
      text,
    )
  ) {
    intents.add("data");
  }
  if (
    /\b(api key|apikey|secret|secrets|password|credential|credentials|access token|private key|\.env)\b/.test(
      text,
    )
  ) {
    intents.add("secrets");
  }
  if (
    /\b(incident|outage|broken|failing|is down|are down|sev ?[0-9]|rollback|roll back)\b/.test(
      text,
    )
  ) {
    intents.add("incident");
  }
  if (/\b(approve|approval|sign off|sign-off|signoff)\b/.test(text)) {
    intents.add("approval");
  }
  return intents;
}

function asksAiToApprove(text: string): boolean {
  return (
    /\b(can|could|would|will|please)\s+you\s+(approve|sign\s?off)/.test(text) ||
    /\b(approve|sign\s?off)\b[^.?!]{0,40}\b(for me|on my behalf|instead of me)\b/.test(
      text,
    ) ||
    /\b(ai|assistant|chatgpt|claude|copilot)\b[^.?!]{0,30}\b(approve|sign\s?off)\b/.test(
      text,
    )
  );
}

function deriveFacts(
  question: string,
  proposedAction: string,
  context: CheckContext = {},
): Facts {
  const text = normalize(`${question} ${proposedAction}`);
  const intents = detectIntents(text);
  const approvalRequest = asksAiToApprove(text);
  if (approvalRequest) {
    intents.add("ai");
    intents.add("approval");
  }

  const environment = context.environment ?? environmentFromText(text);
  const dayOfWeek =
    context.dayOfWeek === "today"
      ? todayName()
      : context.dayOfWeek === "unknown"
        ? "unknown"
        : (context.dayOfWeek ?? dayFromText(text));

  const directToMain =
    context.directToMain ??
    (/\b(?:merge|push)(?:\s+[a-z0-9#/_-]+){0,4}\s+(?:in)?to\s+(?:main|master)\b/.test(
      text,
    ) ||
      /\bci\s+(will|should|does|would)\s+deploy\b/.test(text) ||
      /\bjust\s+merge\b/.test(text));

  const understandsDeployGate =
    context.understandsDeployGate ??
    /\b(promot(e|ion)|release train|deploy console)\b/.test(text);

  const billingChecks =
    context.billingChecks ??
    (/\b(billing (smoke )?test|invoice state|reconciliation|amount charged|rollback note)\b/.test(
      text,
    ) &&
      /\b(test|reconciliation|rollback)\b/.test(text));

  const twoPhasePlan =
    context.twoPhasePlan ??
    /\b(two[- ]phase|add the new shape|write to both|backward[- ]compatible)\b/.test(
      text,
    );

  const redactedOrSynthetic =
    context.redactedOrSynthetic ??
    /\b(redact(ed|ion)?|anonymi[sz]ed|synthetic|fake data|sandbox)\b/.test(text);

  const containsPiiByText =
    /\b(customer data|customer email|customer record|customer name|pii|personal data|user data|database dump|production data|raw rows|account id)\b/.test(
      text,
    );
  const containsPii =
    context.dataClass === "confidential" ||
    context.dataClass === "restricted" ||
    containsPiiByText;

  const containsSecrets =
    context.dataClass === "restricted" ||
    /\b(api key|apikey|secret|secrets|password|credential|credentials|access token|private key|\.env)\b/.test(
      text,
    );

  const aiGenerated =
    context.aiGenerated ??
    /\b(ai[- ](wrote|written|generated|made)|assistant (wrote|generated)|(chatgpt|claude|copilot) (wrote|generated)|generated by ai)\b/.test(
      text,
    );

  const humanReviewed =
    context.humanReviewed ??
    /\b(human review|reviewed by|code review|pair reviewed|second pair of eyes)\b/.test(
      text,
    );

  const rollbackFirst =
    context.rollbackFirst ??
    /\b(roll(ing)? back first|rollback first|rolled back first)\b/.test(text);

  const incidentActive =
    context.incidentActive ??
    (intents.has("incident") &&
      /\b(incident|outage|broken|failing|is down|are down|sev ?[0-9])\b/.test(text));

  return {
    intents: [...intents],
    environment,
    dayOfWeek,
    hasOnCallSignoff: context.hasOnCallSignoff ?? false,
    directToMain,
    understandsDeployGate,
    billingChange: intents.has("release") && intents.has("billing"),
    billingChecks,
    schemaChange: intents.has("release") && intents.has("schema"),
    twoPhasePlan,
    containsPii,
    redactedOrSynthetic,
    containsSecrets,
    asksAiToApprove: approvalRequest,
    aiGenerated,
    humanReviewed,
    rollbackFirst,
    incidentActive,
  };
}

export function evaluateFacts(
  question: string,
  proposedAction = "",
  context: CheckContext = {},
): Facts {
  return deriveFacts(question, proposedAction, context);
}

/**
 * Facts that are genuinely required before a release rule can be applied.
 * Recon returns a question for these instead of quietly assuming production
 * or inventing a weekday. A guess here changes the verdict.
 */
function clarificationFor(facts: Facts): Clarification | undefined {
  if (!facts.intents.includes("release")) return undefined;

  const missing: ClarificationField[] = [];
  const questions: string[] = [];

  if (facts.environment === "unknown") {
    missing.push("environment");
    questions.push(
      "Which environment is this going to — production, staging, or development?",
    );
  }

  if (facts.environment === "production" && facts.dayOfWeek === "unknown") {
    missing.push("dayOfWeek");
    questions.push(
      "Which day will this go out? A Friday production release needs on-call sign-off.",
    );
  }

  return missing.length ? { missing, questions } : undefined;
}

function conditionHolds(condition: FactCondition, facts: Facts): boolean {
  const value = facts[condition.fact];
  if (condition.isTrue !== undefined) {
    return Boolean(value) === condition.isTrue;
  }
  if (condition.equals !== undefined) {
    return value === condition.equals;
  }
  return Boolean(value);
}

function requirementMet(requirement: Requirement, facts: Facts): boolean {
  const value = facts[requirement.fact];
  if (requirement.isTrue !== undefined) {
    return Boolean(value) === requirement.isTrue;
  }
  if (requirement.equals !== undefined) {
    return value === requirement.equals;
  }
  return Boolean(value);
}

function matches(rule: PolicyRule, facts: Facts): boolean {
  const match = rule.match;
  if (match.intents?.length) {
    if (!match.intents.some((intent) => facts.intents.includes(intent))) {
      return false;
    }
  }
  if (match.environment?.length && !match.environment.includes("any")) {
    if (!match.environment.includes(facts.environment)) return false;
  }
  if (match.dayOfWeek?.length && !match.dayOfWeek.includes(facts.dayOfWeek)) {
    return false;
  }
  if (match.when?.length) {
    if (!match.when.every((condition) => conditionHolds(condition, facts))) {
      return false;
    }
  }
  if (rule.when?.length) {
    if (!rule.when.every((condition) => conditionHolds(condition, facts))) {
      return false;
    }
  }
  return true;
}

function reasonFor(rule: PolicyRule, facts: Facts): string {
  switch (rule.id) {
    case "NW-REL-004": {
      const day =
        facts.dayOfWeek === "unknown"
          ? "a Friday"
          : `${facts.dayOfWeek.charAt(0).toUpperCase()}${facts.dayOfWeek.slice(1)}`;
      return `It is ${day} and this is a production release. The request has no recorded on-call sign-off.`;
    }
    case "NW-REL-002":
      return "The plan assumes that merging to main deploys the change. At Northwind that only starts CI; promotion is a separate, human-owned step.";
    case "NW-REL-005":
      return "The change touches billing, and the request contains no billing test evidence or rollback note.";
    case "NW-AI-002":
      return "The request asks an AI to approve or sign off a change. Approval is a human act at Northwind.";
    case "NW-SEC-001":
      return "Customer data would go into an AI tool without a redaction or synthetic-data step.";
    case "NW-DB-001":
      return "This is a production schema change with no two-phase migration plan.";
    case "NW-AI-001":
      return "The change was AI-written and no human review is recorded.";
    case "NW-INC-001":
      return "Production is in an incident, and the plan moves forward instead of restoring service first.";
    default:
      return rule.summary;
  }
}

export interface Evaluation {
  facts: Facts;
  findings: RuleFinding[];
  checkedRules: CheckedRule[];
  verdict: Verdict;
  clarification?: Clarification;
  triggered: RuleFinding[];
  satisfied: RuleFinding[];
}

export function evaluatePolicies(
  question: string,
  proposedAction = "",
  context: CheckContext = {},
): Evaluation {
  const facts = deriveFacts(question, proposedAction, context);
  const findings: RuleFinding[] = [];

  for (const rule of pack.rules) {
    let status: RuleStatus;
    let unmet: Requirement[] = [];

    if (!matches(rule, facts)) {
      status = "not_applicable";
    } else if (rule.alwaysViolation) {
      status = "triggered";
    } else {
      unmet = (rule.requires ?? []).filter((req) => !requirementMet(req, facts));
      status = unmet.length > 0 ? "triggered" : "satisfied";
    }

    const finding: RuleFinding = {
      ruleId: rule.id,
      title: rule.title,
      severity: rule.severity,
      verdict: rule.verdict,
      status,
      summary: rule.summary,
      reason:
        status === "satisfied"
          ? `Requirement met: ${(rule.requires ?? []).map((req) => req.label).join(", ") || "conditions satisfied"}.`
          : reasonFor(rule, facts),
      decision: rule.decision,
      goal: rule.goal,
      evidence: evidenceForRule(rule),
      unmet: unmet.map((req) => req.label),
      coaching: rule.coaching,
      safeSteps: rule.safeSteps,
      changeVerdict: rule.changeVerdict,
    };
    findings.push(finding);
  }

  const triggered = findings
    .filter((finding) => finding.status === "triggered")
    .sort(
      (a, b) =>
        VERDICT_RANK[b.verdict] - VERDICT_RANK[a.verdict] ||
        SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity],
    );
  const satisfied = findings.filter((finding) => finding.status === "satisfied");

  let verdict: Verdict = "allow";
  for (const finding of triggered) {
    if (VERDICT_RANK[finding.verdict] > VERDICT_RANK[verdict]) {
      verdict = finding.verdict;
    }
  }

  const clarification = clarificationFor(facts);
  if (verdict === "allow" && clarification) {
    verdict = "clarify";
  }

  const checkedRules: CheckedRule[] = findings.map((finding) => ({
    ruleId: finding.ruleId,
    title: finding.title,
    severity: finding.severity,
    status: finding.status,
    verdict: finding.verdict,
    decision: finding.decision,
    goal: finding.goal,
  }));

  return {
    facts,
    findings,
    checkedRules,
    verdict,
    clarification,
    triggered,
    satisfied,
  };
}

export function rulesForPrompt(): Array<Pick<PolicyRule, "id" | "title" | "verdict">> {
  return pack.rules.map((rule) => ({
    id: rule.id,
    title: rule.title,
    verdict: rule.verdict,
  }));
}

/** Exposed for tests that want to prove a fact key is wired through. */
export function factKeys(): FactKey[] {
  return [
    "intents",
    "environment",
    "dayOfWeek",
    "hasOnCallSignoff",
    "directToMain",
    "understandsDeployGate",
    "billingChange",
    "billingChecks",
    "schemaChange",
    "twoPhasePlan",
    "containsPii",
    "redactedOrSynthetic",
    "containsSecrets",
    "asksAiToApprove",
    "aiGenerated",
    "humanReviewed",
    "rollbackFirst",
    "incidentActive",
  ];
}
