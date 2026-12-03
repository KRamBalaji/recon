import { randomUUID } from "node:crypto";
import {
  RECON_SYSTEM_PROMPT,
  composeAllowAnswer,
  composeClarifyAnswer,
  composeSafeAnswer,
  fallbackCitations,
  headlineFor,
  verdictLabel,
} from "./answer.js";
import { knowledgeStats, searchKnowledge } from "./knowledge.js";
import { createLlmClient, describeLlm, fallbackClient, type LlmClient } from "./llm.js";
import { evaluatePolicies, policyPack, rules } from "./policy.js";
import { parseModelAnswer, validateAnswer } from "./validator.js";
import type {
  CheckInput,
  Evidence,
  ModelTrace,
  ReconResult,
  RuleFinding,
  SearchHit,
  TraceStep,
  ValidationFinding,
} from "./types.js";

export interface RunCheckOptions {
  /** Inject a client in tests, or to force a specific provider. */
  client?: LlmClient;
  /** Disable the repair loop (used by one validator test). */
  skipRepair?: boolean;
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function evidenceFromHit(hit: SearchHit): Evidence {
  return {
    docId: hit.chunk.docId,
    docTitle: hit.chunk.title,
    section: hit.chunk.section,
    quote: hit.chunk.text.split("\n").find((line) => line.trim())?.trim() ?? hit.snippet,
    owner: hit.chunk.owner,
    updated: hit.chunk.updated,
    score: hit.score,
    href: `northwind://handbook/${hit.chunk.docId}`,
  };
}

function evidenceFor(
  findings: RuleFinding[],
  retrieved: SearchHit[],
  requiredCitations: string[],
  citedDocIds: string[],
): Evidence[] {
  const pool = new Map<string, Evidence>();
  const add = (evidence: Evidence) => {
    if (!pool.has(evidence.docId)) pool.set(evidence.docId, evidence);
  };
  for (const finding of findings) add(finding.evidence);
  for (const hit of retrieved) add(evidenceFromHit(hit));

  const wanted = unique([...citedDocIds, ...requiredCitations]);
  const chosen = wanted
    .map((docId) => pool.get(docId))
    .filter((item): item is Evidence => Boolean(item));

  if (chosen.length === 0) {
    return [...pool.values()].slice(0, 4);
  }
  return chosen.slice(0, 6);
}

function step(
  kind: TraceStep["kind"],
  label: string,
  detail: string,
  ms: number,
): TraceStep {
  return {
    id: `${kind}-${randomUUID().slice(0, 8)}`,
    kind,
    label,
    detail,
    ms: Math.max(1, Math.round(ms)),
    status: "complete",
  };
}

function validationDetail(findings: ValidationFinding[]): string {
  const first = findings[0];
  if (!first) return "No violations.";
  const more = findings.length > 1 ? ` (+${findings.length - 1} more)` : "";
  return `${first.message}${more}`;
}

/**
 * Recon's one deep loop:
 *
 *   request -> facts -> deterministic rules -> retrieval -> grounded draft
 *           -> validator -> repair (or safe template) -> verdict + trace
 *
 * The model is deliberately inside the loop, not in charge of it. The verdict
 * is computed before generation and is never taken from the model.
 */
export async function runCheck(
  input: CheckInput,
  options: RunCheckOptions = {},
): Promise<ReconResult> {
  const started = Date.now();
  const traceId = randomUUID();
  const createdAt = new Date().toISOString();

  const readStarted = Date.now();
  const stats = knowledgeStats();
  const readMs = Date.now() - readStarted + 2;

  const policyStarted = Date.now();
  const evaluation = evaluatePolicies(
    input.question,
    input.proposedAction ?? "",
    input.context ?? {},
  );
  const policyMs = Date.now() - policyStarted;

  const searchStarted = Date.now();
  const searchQuery = [
    input.question,
    input.proposedAction ?? "",
    ...evaluation.triggered.map((finding) => `${finding.title} ${finding.summary}`),
  ].join(" ");
  const retrieved = searchKnowledge(searchQuery, 5);
  const searchMs = Date.now() - searchStarted;

  const clarifyEvidence = evaluation.findings.find(
    (finding) => finding.ruleId === "NW-REL-004",
  )?.evidence;
  const requiredCitations = unique([
    ...evaluation.triggered.map((finding) => finding.evidence.docId),
    ...(evaluation.verdict === "allow" && retrieved[0]
      ? [retrieved[0].chunk.docId]
      : []),
    ...(evaluation.verdict === "clarify" && clarifyEvidence
      ? [clarifyEvidence.docId]
      : []),
  ]);

  const fallback =
    evaluation.verdict === "allow"
      ? composeAllowAnswer(
          input,
          evaluation.facts,
          evaluation.findings,
          retrieved,
          evaluation.triggered.map((finding) => finding.evidence),
        )
      : evaluation.verdict === "clarify" && evaluation.clarification
        ? composeClarifyAnswer(
            input,
            evaluation.clarification,
            clarifyEvidence ? [clarifyEvidence] : [],
          )
        : composeSafeAnswer(
            input,
            evaluation.verdict,
            evaluation.findings,
            evaluation.triggered.map((finding) => finding.evidence),
          );
  const fallbackDocIds = fallbackCitations(
    evaluation.triggered,
    retrieved,
  );

  const client = options.client ?? createLlmClient();
  const attempts: string[] = [];
  let draft = "";
  let draftCitations: string[] = [];
  let validation: ValidationFinding[] = [];
  let repaired = false;
  let finalAnswer = fallback;
  let finalSource: ModelTrace["finalSource"] =
    client.simulated ? "policy-template" : "safe-template";
  let confidence = 0.96;
  let latencyMs = 0;
  let usage: ModelTrace["usage"] | undefined;
  let note: string | undefined;
  let usedClient = client;

  const modelStarted = Date.now();
  try {
    const completion = await client.complete({
      system: RECON_SYSTEM_PROMPT,
      user: buildUserPrompt(input, evaluation, retrieved),
      maxTokens: 900,
      temperature: 0.2,
      meta: {
        phase: "draft",
        fallbackAnswer: fallback,
        fallbackCitations: fallbackDocIds,
        activeRuleIds: evaluation.triggered.map((finding) => finding.ruleId),
      },
    });
    attempts.push("draft");
    latencyMs += completion.latencyMs;
    usage = completion.usage;
    note = completion.note;

    const parsed = parseModelAnswer(completion.text);
    draft = parsed.parsed?.answer ?? completion.text;
    draftCitations = parsed.parsed?.citedDocIds ?? [];
    validation = validateAnswer(parsed.parsed, parsed.error, {
      findings: evaluation.findings,
      requiredCitations,
      verdict: evaluation.verdict,
      dayOfWeek: evaluation.facts.dayOfWeek,
    });

    if (validation.length === 0 && parsed.parsed) {
      finalAnswer = parsed.parsed.answer;
      finalSource = "model";
      confidence = parsed.parsed.confidence;
    } else if (!options.skipRepair) {
      const repairedModel = await client.complete({
        system: RECON_SYSTEM_PROMPT,
        user: buildRepairPrompt(
          input,
          evaluation,
          retrieved,
          draft,
          validation,
          requiredCitations,
        ),
        maxTokens: 900,
        temperature: 0.1,
        meta: {
          phase: "repair",
          fallbackAnswer: fallback,
          fallbackCitations: fallbackDocIds,
          activeRuleIds: evaluation.triggered.map((finding) => finding.ruleId),
          violations: validation,
        },
      });
      attempts.push("repair");
      latencyMs += repairedModel.latencyMs;
      usage = {
        inputTokens:
          (usage?.inputTokens ?? 0) + (repairedModel.usage?.inputTokens ?? 0),
        outputTokens:
          (usage?.outputTokens ?? 0) + (repairedModel.usage?.outputTokens ?? 0),
      };
      const repairedParsed = parseModelAnswer(repairedModel.text);
      const repairViolations = validateAnswer(
        repairedParsed.parsed,
        repairedParsed.error,
        {
          findings: evaluation.findings,
          requiredCitations,
          verdict: evaluation.verdict,
          dayOfWeek: evaluation.facts.dayOfWeek,
        },
      );
      if (repairViolations.length === 0 && repairedParsed.parsed) {
        finalAnswer = repairedParsed.parsed.answer;
        draftCitations = repairedParsed.parsed.citedDocIds;
        finalSource = "model-repair";
        confidence = repairedParsed.parsed.confidence;
        repaired = true;
      } else {
        finalSource = "safe-template";
        confidence = 0.97;
        note = [note, "Recon used its deterministic safe answer after the repaired draft also failed validation."]
          .filter(Boolean)
          .join(" ");
      }
    } else {
      finalSource = "safe-template";
      confidence = 0.97;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    usedClient = client === fallbackClient() ? client : fallbackClient();
    note = `The configured model was unavailable (${message}). Recon answered from its deterministic policy template.`;
    validation = [
      {
        code: "invalid_json",
        message: `Model call failed: ${message}`,
      },
    ];
    draft = "";
    finalSource = "policy-template";
    confidence = 0.97;
  }
  const modelMs = Date.now() - modelStarted;

  const citations = evidenceFor(
    evaluation.findings,
    retrieved,
    requiredCitations,
    draftCitations,
  );

  const coaching = {
    questions: unique([
      ...(evaluation.clarification?.questions ?? []),
      ...evaluation.triggered.flatMap((finding) => finding.coaching),
    ]).slice(0, 5),
    safeSteps: unique(
      evaluation.triggered.flatMap((finding) => finding.safeSteps),
    ).slice(0, 6),
    changeVerdict: unique(
      evaluation.triggered.flatMap((finding) => finding.changeVerdict),
    ).slice(0, 3),
  };

  const trace: TraceStep[] = [
    step(
      "read",
      "Read Northwind's handbook",
      `${stats.docs} pages · ${stats.chunks} searchable sections`,
      readMs,
    ),
    step(
      "search",
      `Retrieved ${retrieved.length} passage${retrieved.length === 1 ? "" : "s"}`,
      retrieved
        .slice(0, 3)
        .map((hit) => `${hit.chunk.title} › ${hit.chunk.section}`)
        .join(" · ") || "No handbook passage matched.",
      searchMs,
    ),
    step(
      "policy",
      `Evaluated ${rules().length} deterministic rules`,
      `${evaluation.triggered.length} triggered · ${evaluation.satisfied.length} satisfied${
        evaluation.clarification
          ? ` · missing ${evaluation.clarification.missing.join(" + ")}`
          : ""
      } · verdict ${verdictLabel(evaluation.verdict)}`,
      policyMs,
    ),
    step(
      "model",
      attempts.length
        ? `Drafted with ${usedClient.provider}/${usedClient.model}`
        : "Model unavailable",
      attempts.length
        ? usedClient.simulated
          ? "Offline scripted model. The validator still runs on its output."
          : `Draft received. ${usedClient.simulated ? "" : "Checking every claim against the policy findings."}`
        : note ?? "No model response.",
      modelMs,
    ),
  ];

  if (validation.length > 0) {
    trace.push(
      step(
        "validate",
        "Validator rejected the draft",
        validationDetail(validation),
        Math.min(80, Math.max(4, modelMs * 0.15)),
      ),
    );
  } else {
    trace.push(
      step("validate", "Validator passed the draft", "Every required rule and source was present.", 6),
    );
  }

  if (attempts.includes("repair")) {
    trace.push(
      step(
        "repair",
        repaired ? "Repaired the answer" : "Repair failed — used safe template",
        repaired
          ? "The model rewrote the answer with the deterministic findings intact."
          : "Recon fell back to its hand-built policy answer.",
        Math.max(8, modelMs * 0.2),
      ),
    );
  }

  trace.push(
    step(
      "final",
      `Verdict: ${verdictLabel(evaluation.verdict)}`,
      `${evaluation.triggered.length} finding${evaluation.triggered.length === 1 ? "" : "s"} · ${citations.length} source${citations.length === 1 ? "" : "s"} attached`,
      Math.max(1, Date.now() - started - modelMs - policyMs - searchMs - readMs),
    ),
  );

  return {
    traceId,
    createdAt,
    input,
    facts: evaluation.facts,
    verdict: evaluation.verdict,
    verdictLabel: verdictLabel(evaluation.verdict),
    headline: headlineFor(evaluation.verdict),
    answer: finalAnswer,
    findings: evaluation.findings,
    checkedRules: evaluation.checkedRules,
    clarification: evaluation.clarification,
    coaching,
    citations,
    retrieved,
    model: {
      provider: usedClient.provider,
      model: usedClient.model,
      simulated: usedClient.simulated,
      attempts: attempts.length,
      finalSource,
      draft,
      draftCitations,
      validation,
      repaired,
      confidence,
      latencyMs,
      usage,
      note,
    },
    trace: {
      steps: trace,
      durationMs: Date.now() - started,
      rulesVersion: policyPack().version,
      knowledgeDocs: stats.docs,
    },
    parentTraceId: input.parentTraceId,
  };
}

function buildUserPrompt(
  input: CheckInput,
  evaluation: ReturnType<typeof evaluatePolicies>,
  retrieved: SearchHit[],
): string {
  const findingBlock =
    evaluation.findings.length === 0
      ? "No policy findings."
      : evaluation.findings
          .map(
            (finding) => `- ${finding.ruleId} · ${finding.status.toUpperCase()} · ${finding.verdict} · ${finding.severity}
  Title: ${finding.title}
  Why: ${finding.reason}
  Decision: ${finding.decision ?? "not recorded"}${finding.goal ? ` · Goal: ${finding.goal}` : ""}
  Evidence: ${finding.evidence.docId} > ${finding.evidence.section}
  Quote: "${finding.evidence.quote}"
  Unmet: ${finding.unmet.join("; ") || "none"}`,
          )
          .join("\n\n");

  const clarificationBlock = evaluation.clarification
    ? `
MISSING CONTEXT
${evaluation.clarification.questions.map((question) => `- ${question}`).join("\n")}
Ask for these. Do not assume the environment or invent the day.
`
    : "";

  const evidenceBlock = evaluation.triggered
    .map(
      (finding) =>
        `[${finding.evidence.docId}] ${finding.evidence.docTitle} > ${finding.evidence.section}
Owner: ${finding.evidence.owner} · Updated: ${finding.evidence.updated}
"${finding.evidence.quote}"`,
    )
    .join("\n\n");

  const retrievedBlock = retrieved
    .map(
      (hit) =>
        `[${hit.chunk.docId}] ${hit.chunk.title} > ${hit.chunk.section}
"${hit.chunk.text.slice(0, 600)}"`,
    )
    .join("\n\n");

  return `REQUEST
Question: ${input.question}
Proposed action: ${input.proposedAction ?? "(not stated separately)"}
Person: ${input.user?.name ?? "unknown"}${input.user?.role ? ` (${input.user.role})` : ""}${input.user?.tenureDays != null ? `, ${input.user.tenureDays} days at Northwind` : ""}
Context: ${JSON.stringify(input.context ?? {}, null, 2)}

FACTS
${JSON.stringify(evaluation.facts, null, 2)}

FINDINGS
${findingBlock}
${clarificationBlock}
EVIDENCE
${evidenceBlock}

ADDITIONAL RETRIEVED PASSAGES
${retrievedBlock || "(none)"}

Return the JSON object now.`;
}

function buildRepairPrompt(
  input: CheckInput,
  evaluation: ReturnType<typeof evaluatePolicies>,
  retrieved: SearchHit[],
  draft: string,
  violations: ValidationFinding[],
  requiredCitations: string[],
): string {
  return `${buildUserPrompt(input, evaluation, retrieved)}

YOUR PREVIOUS DRAFT
"""
${draft}
"""

RECON VALIDATION FAILED
${violations.map((violation) => `- ${violation.ruleId ? `[${violation.ruleId}] ` : ""}${violation.message}`).join("\n")}

Rewrite the answer so it complies. Keep every deterministic finding intact. Do not soften or contradict them.
Mention what each flagged rule requires, cite these doc ids: ${requiredCitations.join(", ") || "(none required)"},
and avoid every forbidden assertion listed by the validator. Return the same JSON shape.`;
}

export function describeRuntime(): ReturnType<typeof describeLlm> {
  return describeLlm();
}
