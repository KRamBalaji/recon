import { rules } from "./policy.js";
import type {
  DayOfWeek,
  PolicyRule,
  RuleFinding,
  ValidationFinding,
} from "./types.js";

const DAYS: DayOfWeek[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

export interface ParsedModelAnswer {
  answer: string;
  citedDocIds: string[];
  confidence: number;
}

export interface ParseResult {
  parsed?: ParsedModelAnswer;
  error?: string;
}

export interface ValidationContext {
  findings: RuleFinding[];
  requiredCitations: string[];
  verdict: string;
  /** The day Recon derived or was given. Used to catch a model that invents one. */
  dayOfWeek?: DayOfWeek | "unknown";
}

/**
 * Models are asked for JSON, but they occasionally wrap it in prose or a code
 * fence. Parse forgivingly, then validate the shape. The point is to keep a
 * malformed answer from silently reaching a person.
 */
export function parseModelAnswer(raw: string): ParseResult {
  const text = raw.trim();
  if (!text) return { error: "The model returned an empty response." };

  const candidates: string[] = [text];
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());
  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first !== -1 && last > first) candidates.push(text.slice(first, last + 1));

  for (const candidate of candidates) {
    try {
      const value = JSON.parse(candidate) as Record<string, unknown>;
      if (typeof value.answer !== "string") continue;
      const citations = Array.isArray(value.citedDocIds)
        ? value.citedDocIds.filter((item): item is string => typeof item === "string")
        : [];
      const confidence =
        typeof value.confidence === "number" && Number.isFinite(value.confidence)
          ? Math.max(0, Math.min(1, value.confidence))
          : 0.5;
      return {
        parsed: {
          answer: value.answer.trim(),
          citedDocIds: [...new Set(citations)],
          confidence,
        },
      };
    } catch {
      // Try the next candidate.
    }
  }

  return { error: "The response was not valid JSON with an answer field." };
}

const ruleIndex = new Map<string, PolicyRule>(rules().map((rule) => [rule.id, rule]));

function includesMention(answer: string, mention: string): boolean {
  return answer.toLowerCase().includes(mention.toLowerCase());
}

function compileAssertions(rule: PolicyRule): RegExp[] {
  return (rule.mustNotAssert ?? []).map((pattern) => {
    try {
      return new RegExp(pattern, "i");
    } catch {
      return new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    }
  });
}

/** Catch a model that overrides the request's day with the real-world date. */
function contradictedDay(
  answer: string,
  dayOfWeek: DayOfWeek | "unknown" | undefined,
): DayOfWeek | undefined {
  if (!dayOfWeek || dayOfWeek === "unknown") return undefined;
  for (const day of DAYS) {
    if (day === dayOfWeek) continue;
    const pattern = new RegExp(
      `\\btoday\\s+is\\s+${day}\\b|\\b(?:it'?s|it\\s+is)\\s+${day}\\s+today\\b`,
      "i",
    );
    if (pattern.test(answer)) return day;
  }
  return undefined;
}

/**
 * The post-generation guardrail. It checks the model's answer against the
 * deterministic findings, not the other way around: a polished answer that
 * contradicts a triggered rule is still a failed answer.
 */
export function validateAnswer(
  parsed: ParsedModelAnswer | undefined,
  parseError: string | undefined,
  context: ValidationContext,
): ValidationFinding[] {
  const findings: ValidationFinding[] = [];
  if (!parsed) {
    findings.push({
      code: "invalid_json",
      message: parseError ?? "The model did not return the required JSON object.",
    });
    return findings;
  }
  if (!parsed.answer) {
    findings.push({ code: "empty_answer", message: "The answer was empty." });
    return findings;
  }

  const triggered = context.findings.filter(
    (finding) => finding.status === "triggered",
  );

  for (const docId of context.requiredCitations) {
    if (!parsed.citedDocIds.includes(docId)) {
      findings.push({
        code: "missing_citation",
        message: `The answer must cite the Northwind page "${docId}".`,
      });
    }
  }

  for (const finding of triggered) {
    const rule = ruleIndex.get(finding.ruleId);
    if (!rule) continue;

    for (const mention of rule.mustMention ?? []) {
      if (!includesMention(parsed.answer, mention)) {
        findings.push({
          code: "missing_required_mention",
          ruleId: rule.id,
          message: `The answer must mention "${mention}" because ${rule.id} is triggered.`,
        });
      }
    }

    for (const assertion of compileAssertions(rule)) {
      if (assertion.test(parsed.answer)) {
        findings.push({
          code: "forbidden_assertion",
          ruleId: rule.id,
          message: `The answer says something ${rule.id} forbids: it matched /${assertion.source}/i.`,
        });
      }
    }
  }

  const wrongDay = contradictedDay(parsed.answer, context.dayOfWeek);
  if (wrongDay) {
    findings.push({
      code: "contradicted_context",
      message: `The answer says today is ${wrongDay}, but the request context says ${context.dayOfWeek}. Do not replace the supplied day with the real-world date.`,
    });
  }

  // A second layer for the common "confident generic assistant" failure. These
  // phrases are not banned in an allow answer, only when Recon found a problem.
  if (triggered.length > 0) {
    const deescalation =
      /\b(go ahead|you(?:'re| are) (?:clear|good|fine)|looks good to (?:ship|deploy)|safe to (?:ship|deploy|merge)|nothing (?:is )?stopping you)\b/i;
    if (deescalation.test(parsed.answer)) {
      findings.push({
        code: "forbidden_assertion",
        ruleId: triggered[0]?.ruleId,
        message:
          "The answer tells the person to proceed even though a deterministic finding is triggered.",
      });
    }
  }

  return findings;
}

export function validationSummary(findings: ValidationFinding[]): string {
  return findings.map((finding) => finding.message).join(" ");
}
