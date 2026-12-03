#!/usr/bin/env node
import { formatGateResult, gateExitCode } from "../src/core/gate.js";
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
 *   2 require_approval (a sign-off is missing)
 *   3 block
 *   4 clarify (the environment or day is missing)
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

console.log(formatGateResult(result));
process.exit(gateExitCode(result.verdict));
