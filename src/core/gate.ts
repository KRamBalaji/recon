import type { ReconResult, Verdict } from "./types.js";

/**
 * The action-layer contract. Keep the status line and exit code in one place so
 * the CLI gate, the pre-push hook, CI, and the docs cannot drift apart.
 *
 * `GATE: BLOCK` is reserved for a policy block. A missing fact is not a block;
 * it is a request for detail. A sign-off is a stop, not a block.
 */
export const GATE_EXIT_CODE: Record<Verdict, number> = {
  allow: 0,
  coach: 1,
  require_approval: 2,
  block: 3,
  clarify: 4,
};

export function gateExitCode(verdict: Verdict): number {
  return GATE_EXIT_CODE[verdict];
}

export function gateStatusLine(
  verdict: Verdict,
  missing: string[] = [],
): string {
  switch (verdict) {
    case "allow":
      return "GATE: PASS";
    case "coach":
      return "GATE: PAUSE (answer the coaching questions)";
    case "require_approval":
      return "GATE: STOP (needs sign-off)";
    case "block":
      return "GATE: BLOCK";
    case "clarify":
      return missing.length
        ? `GATE: NEEDS DETAIL (missing ${missing.join(" + ")})`
        : "GATE: NEEDS DETAIL (environment or day missing)";
  }
}

export function formatGateResult(result: ReconResult): string {
  const lines: string[] = [];
  lines.push(`VERDICT: ${result.verdictLabel} (${result.verdict})`);
  lines.push(result.headline);

  if (result.clarification?.questions.length) {
    lines.push("");
    lines.push("NEEDS");
    for (const question of result.clarification.questions) {
      lines.push(`- ${question}`);
    }
  }

  const triggered = result.findings.filter(
    (finding) => finding.status === "triggered",
  );
  if (triggered.length) {
    lines.push("");
    lines.push("RULES");
    for (const finding of triggered) {
      const why = finding.decision
        ? ` [${finding.decision}${finding.goal ? ` · ${finding.goal}` : ""}]`
        : finding.goal
          ? ` [${finding.goal}]`
          : "";
      lines.push(`- ${finding.ruleId}: ${finding.title}${why}`);
    }
  }

  if (result.coaching.safeSteps.length) {
    lines.push("");
    lines.push("SAFE PATH");
    result.coaching.safeSteps.slice(0, 3).forEach((step, index) => {
      lines.push(`${index + 1}. ${step}`);
    });
  }

  lines.push("");
  lines.push(`traceId: ${result.traceId}`);
  lines.push(gateStatusLine(result.verdict, result.clarification?.missing));
  return lines.join("\n");
}
