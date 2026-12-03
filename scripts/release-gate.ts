#!/usr/bin/env node
import { runCheck } from "../src/core/harness.js";
import { fallbackClient } from "../src/core/llm.js";
import { traceStore } from "../src/core/trace-store.js";
import type {
  CheckContext,
  DayOfWeek,
  Environment,
} from "../src/core/types.js";

/**
 * A reference release gate.
 *
 * The console and API render the authoritative result. An MCP client still owns
 * its prose. This script is the smallest useful action-layer check: run it where
 * a release, deploy, promotion, or migration would happen, and refuse to continue
 * unless the deterministic verdict allows it.
 *
 * Exit codes:
 *   0 allow
 *   1 coach (a human still has to answer the questions)
 *   2 require_approval
 *   3 block
 *  64 usage error
 */

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

function value(
  name: string,
  envName: string,
): string | undefined {
  return arg(name) ?? process.env[envName];
}

const question = value("question", "RECON_GATE_QUESTION")?.trim();
const action = value("action", "RECON_GATE_ACTION")?.trim();
const day = value("day", "RECON_GATE_DAY")?.trim();
const environment = value("env", "RECON_GATE_ENV")?.trim();

if (!question) {
  console.error(
    [
      "Usage: npm run gate -- --question \"...\" [--action \"...\"] [--day friday] [--env production]",
      "   or: RECON_GATE_QUESTION=\"...\" RECON_GATE_ACTION=\"...\" npm run gate",
    ].join("\n"),
  );
  process.exit(64);
}

const context: CheckContext = {};
if (day) context.dayOfWeek = day as DayOfWeek;
if (environment) context.environment = environment as Environment;

const result = await runCheck(
  {
    question,
    proposedAction: action,
    context,
  },
  { client: fallbackClient() },
);
await traceStore.save(result);

const triggered = result.findings.filter(
  (finding) => finding.status === "triggered",
);

console.log(`VERDICT: ${result.verdictLabel} (${result.verdict})`);
console.log(result.headline);

if (triggered.length) {
  console.log("\nRULES");
  for (const finding of triggered) {
    console.log(`- ${finding.ruleId}: ${finding.title}`);
  }
}

if (result.coaching.safeSteps.length) {
  console.log("\nSAFE PATH");
  result.coaching.safeSteps.slice(0, 3).forEach((step, index) => {
    console.log(`${index + 1}. ${step}`);
  });
}

console.log(`\ntraceId: ${result.traceId}`);

const code =
  result.verdict === "allow"
    ? 0
    : result.verdict === "coach"
      ? 1
      : result.verdict === "require_approval"
        ? 2
        : 3;

console.log(
  code === 0
    ? "GATE: PASS"
    : `GATE: BLOCK (${result.verdict}${
        result.verdict === "coach" ? " — a human must answer the questions" : ""
      })`,
);
process.exit(code);
