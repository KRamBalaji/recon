import "dotenv/config";
import { runCheck } from "../core/harness.js";
import { mayaFriday, signoffFollowup } from "../core/scenarios.js";
import { traceStore } from "../core/trace-store.js";
import type { ReconResult } from "../core/types.js";

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const custom = args.find((arg) => !arg.startsWith("--"));

const palette = {
  dim: "\u001b[2m",
  bold: "\u001b[1m",
  red: "\u001b[31m",
  yellow: "\u001b[33m",
  green: "\u001b[32m",
  cyan: "\u001b[36m",
  reset: "\u001b[0m",
};

function verdictColor(result: ReconResult): string {
  if (result.verdict === "block") return palette.red;
  if (result.verdict === "require_approval") return palette.yellow;
  if (result.verdict === "coach" || result.verdict === "clarify") return palette.cyan;
  return palette.green;
}

function printResult(result: ReconResult): void {
  const color = verdictColor(result);
  const triggered = result.findings.filter(
    (finding) => finding.status === "triggered",
  );

  console.log(
    `\n${color}${palette.bold}${result.verdictLabel}${palette.reset}  ${palette.bold}${result.headline}${palette.reset}\n`,
  );
  console.log(result.answer);
  console.log(`\n${palette.dim}${"─".repeat(76)}${palette.reset}`);
  console.log(`${palette.bold}Findings${palette.reset}`);
  for (const finding of triggered) {
    console.log(
      `${color}●${palette.reset} ${palette.bold}${finding.ruleId}${palette.reset}  ${finding.title} ${palette.dim}(${finding.verdict}, ${finding.severity})${palette.reset}`,
    );
    console.log(`  ${finding.reason}`);
    if (finding.decision) {
      console.log(
        `  ${palette.dim}${finding.decision}${finding.goal ? ` · ${finding.goal}` : ""}${palette.reset}`,
      );
    }
  }
  if (triggered.length === 0) {
    console.log(
      result.clarification
        ? `${palette.cyan}No rule applied yet. ${result.clarification.questions.join(" ")}${palette.reset}`
        : `${palette.green}No rules triggered.${palette.reset}`,
    );
  }
  console.log(`\n${palette.bold}Sources${palette.reset}`);
  for (const citation of result.citations) {
    console.log(
      `  ${citation.docTitle} › ${citation.section} ${palette.dim}(${citation.docId}, updated ${citation.updated})${palette.reset}`,
    );
  }
  console.log(`\n${palette.dim}${"─".repeat(76)}${palette.reset}`);
  console.log(
    `${palette.dim}trace ${result.traceId} · ${result.model.provider}/${result.model.model}${result.model.simulated ? " (simulated)" : ""} · validator: ${result.model.finalSource} · ${result.trace.durationMs}ms${palette.reset}`,
  );
  console.log(
    `${palette.dim}findings: ${triggered.length} · verified rules: ${result.checkedRules.length - triggered.length} · sources: ${result.citations.length}${palette.reset}\n`,
  );
}

async function main(): Promise<void> {
  const input = custom
    ? {
        ...mayaFriday,
        question: custom,
        proposedAction: undefined,
      }
    : mayaFriday;

  console.log(
    `\n${palette.bold}Recon${palette.reset} ${palette.dim}— a guardrail check before Maya ships${palette.reset}`,
  );
  console.log(`${palette.dim}Request:${palette.reset} ${input.question}`);

  const result = await runCheck(input);
  await traceStore.save(result);
  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printResult(result);
  }

  if (!custom) {
    console.log(
      `${palette.dim}Now the same request after the on-call sign-off and the promotion step are recorded…${palette.reset}`,
    );
    const followup = await runCheck(signoffFollowup(result));
    await traceStore.save(followup);
    await traceStore.recordOutcome(
      result.traceId,
      "signoff_received",
      "On-call engineer recorded /oncall approve for this change.",
      "Nora Patel (on-call)",
    );
    if (asJson) {
      console.log(JSON.stringify(followup, null, 2));
    } else {
      printResult(followup);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
