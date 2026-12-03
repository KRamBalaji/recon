#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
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
 * The pre-push gate. Git feeds it one line per pushed ref:
 *
 *   <local ref> <local sha> <remote ref> <remote sha>
 *
 * A release declares itself in the commit message so the gate does not have to
 * guess from a filename:
 *
 *   Recon-Release: Deploy the invoice rounding fix to production
 *   Recon-Question: Can I deploy the invoice rounding fix to production?
 *   Recon-Day: thursday
 *   Recon-Env: production
 *
 * Version tags must carry a declaration in the tagged commit. Ordinary pushes
 * with no declaration are left alone; the hook does not pretend to infer a
 * release from unrelated commit text.
 */

export interface PushRef {
  localRef: string;
  localSha: string;
  remoteRef: string;
  remoteSha: string;
}

export interface ReleaseDeclaration {
  action: string;
  question: string;
  day?: DayOfWeek | "today";
  environment?: Environment;
}

const DAYS = new Set<DayOfWeek | "today">([
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "today",
]);

const ENVIRONMENTS = new Set<Environment>([
  "production",
  "staging",
  "development",
  "unknown",
]);

const ZERO_SHA = /^0+$/;
const RELEASE_TAG = /refs\/tags\/(?:release|v?\d)/i;

export function parsePushLines(input: string): PushRef[] {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/))
    .filter(
      (parts): parts is [string, string, string, string] =>
        parts.length >= 4 &&
        parts[0]!.startsWith("refs/") &&
        parts[2]!.startsWith("refs/"),
    )
    .map(([localRef, localSha, remoteRef, remoteSha]) => ({
      localRef,
      localSha,
      remoteRef,
      remoteSha,
    }));
}

function trailer(message: string, key: string): string | undefined {
  const prefix = `${key.toLowerCase()}:`;
  for (const line of message.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.toLowerCase().startsWith(prefix)) {
      return trimmed.slice(prefix.length).trim() || undefined;
    }
  }
  return undefined;
}

export function parseReleaseDeclaration(
  message: string,
): ReleaseDeclaration | undefined {
  const action = trailer(message, "Recon-Release");
  if (!action) return undefined;

  const question = trailer(message, "Recon-Question") ?? action;
  const day = trailer(message, "Recon-Day");
  const environment = trailer(message, "Recon-Env");

  if (day && !DAYS.has(day.toLowerCase() as DayOfWeek | "today")) {
    throw new Error(
      `Invalid Recon-Day "${day}". Use a weekday name, "today", or omit it.`,
    );
  }
  if (
    environment &&
    !ENVIRONMENTS.has(environment.toLowerCase() as Environment)
  ) {
    throw new Error(
      `Invalid Recon-Env "${environment}". Use production, staging, development, unknown, or omit it.`,
    );
  }

  return {
    action,
    question,
    day: day?.toLowerCase() as DayOfWeek | "today" | undefined,
    environment: environment?.toLowerCase() as Environment | undefined,
  };
}

function git(args: string[]): string {
  return execFileSync("git", args, {
    cwd: process.cwd(),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function commitsFor(ref: PushRef): string[] {
  if (ZERO_SHA.test(ref.remoteSha)) {
    try {
      return git([
        "rev-list",
        ref.localSha,
        "--not",
        "--remotes",
        "--max-count=50",
      ])
        .split("\n")
        .filter(Boolean);
    } catch {
      return git(["rev-list", "--max-count=50", ref.localSha])
        .split("\n")
        .filter(Boolean);
    }
  }
  return git(["rev-list", `${ref.remoteSha}..${ref.localSha}`])
    .split("\n")
    .filter(Boolean);
}

function messageFor(sha: string): string {
  return git(["log", "-1", "--format=%B", sha]);
}

function taggedCommit(sha: string): string {
  return git(["rev-list", "-n", "1", sha]);
}

function contextFor(declaration: ReleaseDeclaration): CheckContext {
  const context: CheckContext = {};
  if (declaration.day) context.dayOfWeek = declaration.day;
  if (declaration.environment) {
    context.environment = declaration.environment;
  }
  return context;
}

async function main(): Promise<void> {
  const refs = parsePushLines(
    await new Promise<string>((resolve) => {
      if (process.stdin.isTTY) {
        resolve("");
        return;
      }
      let data = "";
      process.stdin.setEncoding("utf8");
      process.stdin.on("data", (chunk) => {
        data += chunk;
      });
      process.stdin.on("end", () => resolve(data));
      // `npm run` can leave stdin open; treat an empty pipe as no refs.
      process.stdin.on("error", () => resolve(data));
    }),
  );

  if (refs.length === 0) {
    console.log("Recon pre-push gate: no pushed refs to check.");
    return;
  }

  const commits = new Set<string>();
  const missingTagDeclarations: string[] = [];

  for (const ref of refs) {
    if (ref.localRef.startsWith("refs/tags/") && RELEASE_TAG.test(ref.localRef)) {
      const sha = taggedCommit(ref.localSha);
      commits.add(sha);
      const declaration = parseReleaseDeclaration(messageFor(sha));
      if (!declaration) missingTagDeclarations.push(ref.localRef);
      continue;
    }
    for (const sha of commitsFor(ref)) commits.add(sha);
  }

  if (missingTagDeclarations.length) {
    console.error("Recon pre-push gate: release tag has no declaration.");
    for (const tag of missingTagDeclarations) {
      console.error(`- ${tag}`);
    }
    console.error(
      "\nAdd a Recon-Release trailer to the tagged commit, then push the tag again.",
    );
    console.error("GATE: NEEDS DETAIL (release tag has no Recon-Release trailer)");
    process.exitCode = 4;
    return;
  }

  const declarations: Array<{ sha: string; declaration: ReleaseDeclaration }> =
    [];
  for (const sha of commits) {
    try {
      const declaration = parseReleaseDeclaration(messageFor(sha));
      if (declaration) declarations.push({ sha, declaration });
    } catch (error) {
      console.error(
        `Recon pre-push gate: ${error instanceof Error ? error.message : String(error)}`,
      );
      console.error(`Commit: ${sha}`);
      process.exitCode = 64;
      return;
    }
  }

  if (declarations.length === 0) {
    console.log(
      "Recon pre-push gate: no release declaration in this push (skipped).",
    );
    return;
  }

  let exitCode = 0;
  for (const { sha, declaration } of declarations) {
    const result = await runCheck(
      {
        question: declaration.question,
        proposedAction: declaration.action,
        context: contextFor(declaration),
      },
      { client: fallbackClient() },
    );
    await traceStore.save(result);
    console.log(`\nRELEASE ${sha.slice(0, 12)}`);
    console.log(formatGateResult(result));
    exitCode = Math.max(exitCode, gateExitCode(result.verdict));
  }

  process.exitCode = exitCode;
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (invokedDirectly) {
  main().catch((error: unknown) => {
    console.error(
      `Recon pre-push gate: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 64;
  });
}
