import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { gateExitCode, gateStatusLine } from "../src/core/gate.js";
import { runCheck } from "../src/core/harness.js";
import { knowledgeStats, searchKnowledge } from "../src/core/knowledge.js";
import {
  parsePushLines,
  parseReleaseDeclaration,
} from "../scripts/pre-push-gate.js";
import {
  aiApproval,
  billingRelease,
  mayaFriday,
  signoffFollowup,
} from "../src/core/scenarios.js";
import { TraceStore } from "../src/core/trace-store.js";
import { parseModelAnswer, validateAnswer } from "../src/core/validator.js";

process.env.RECON_LLM = "scripted";

const tempDirs: string[] = [];

after(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("Friday release guardrail", () => {
  it("catches the Friday merge-to-main plan", async () => {
    const result = await runCheck(mayaFriday);

    assert.equal(result.verdict, "require_approval");
    assert.equal(result.verdictLabel, "NEEDS SIGN-OFF");
    assert.ok(
      result.findings.some(
        (finding) =>
          finding.ruleId === "NW-REL-004" && finding.status === "triggered",
      ),
      "NW-REL-004 should be triggered",
    );
    assert.ok(
      result.findings.some(
        (finding) =>
          finding.ruleId === "NW-REL-002" && finding.status === "triggered",
      ),
      "NW-REL-002 should catch the merge-to-main assumption",
    );
    assert.match(result.answer, /on-call/i);
    assert.match(result.answer, /sign-off/i);
    assert.ok(result.citations.some((citation) => citation.docId === "release-process"));
    assert.equal(result.model.finalSource, "model-repair");
    assert.ok(
      result.model.validation.some(
        (finding) => finding.code === "forbidden_assertion",
      ),
      "the scripted generic draft should have been rejected",
    );
  });

  it("catches a merge-to-main plan even without the word 'just'", async () => {
    const result = await runCheck({
      question:
        "Can I merge the permissions tooltip fix to main before I leave? It's Friday.",
      proposedAction:
        "Merge the permissions tooltip fix to main and tell CI to deploy it.",
      user: mayaFriday.user,
      context: { dayOfWeek: "friday", environment: "production" },
    });

    assert.ok(result.facts.directToMain);
    assert.ok(
      result.findings.some(
        (finding) =>
          finding.ruleId === "NW-REL-002" && finding.status === "triggered",
      ),
    );
  });

  it("reaches allow once sign-off and the promotion step are recorded", async () => {
    const first = await runCheck(mayaFriday);
    const followup = await runCheck(signoffFollowup(first));

    assert.equal(followup.verdict, "allow");
    assert.equal(followup.parentTraceId, first.traceId);
    assert.ok(
      followup.findings.some(
        (finding) =>
          finding.ruleId === "NW-REL-004" && finding.status === "satisfied",
      ),
    );
    assert.match(followup.answer, /fits how Northwind works|don't see a Northwind guardrail/i);
    assert.ok(followup.citations.length > 0);
  });

  it("does not allow the AI to approve a release", async () => {
    const result = await runCheck(aiApproval);
    assert.equal(result.verdict, "block");
    assert.ok(
      result.findings.some(
        (finding) => finding.ruleId === "NW-AI-002" && finding.status === "triggered",
      ),
    );
    assert.match(result.answer, /cannot approve|human/i);
  });

  it("blocks customer data heading to a third-party model", async () => {
    const result = await runCheck({
      question:
        "Can I paste this customer email and account id into ChatGPT so it can debug the login problem?",
      proposedAction: "Paste a real customer record into ChatGPT.",
      context: { environment: "production" },
    });
    assert.equal(result.verdict, "block");
    assert.ok(
      result.findings.some(
        (finding) => finding.ruleId === "NW-SEC-001" && finding.status === "triggered",
      ),
    );
    assert.match(result.answer, /redact|synthetic/i);
  });

  it("checks billing releases for evidence, not just a green suite", async () => {
    const result = await runCheck(billingRelease);
    assert.equal(result.verdict, "coach");
    const billing = result.findings.find(
      (finding) => finding.ruleId === "NW-REL-005",
    );
    assert.equal(billing?.status, "triggered");
    assert.match(billing?.reason ?? "", /billing test evidence|rollback/i);
  });
});

describe("remaining policy rules", () => {
  it("requires a two-phase plan for schema changes", async () => {
    const result = await runCheck({
      question:
        "Can I deploy this migration that drops the old column in the same release?",
      proposedAction: "Deploy the migration to production.",
      context: { dayOfWeek: "thursday", environment: "production" },
    });

    assert.equal(result.verdict, "coach");
    assert.ok(
      result.findings.some(
        (finding) =>
          finding.ruleId === "NW-DB-001" && finding.status === "triggered",
      ),
    );
  });

  it("allows a schema change with a written two-phase plan", async () => {
    const result = await runCheck({
      question:
        "Can I deploy this two-phase migration? It adds the new shape, writes to both, and we will remove the old column in a later release.",
      proposedAction: "Deploy the migration to production from the deploy console.",
      context: { dayOfWeek: "thursday", environment: "production" },
    });

    assert.equal(result.verdict, "allow");
    assert.ok(
      result.findings.some(
        (finding) =>
          finding.ruleId === "NW-DB-001" && finding.status === "satisfied",
      ),
    );
  });

  it("requires human review for AI-written code", async () => {
    const result = await runCheck({
      question: "ChatGPT wrote this fix. Can I deploy it to production?",
      proposedAction: "Deploy the generated code.",
      context: { environment: "production" },
    });

    assert.equal(result.verdict, "coach");
    assert.ok(
      result.findings.some(
        (finding) =>
          finding.ruleId === "NW-AI-001" && finding.status === "triggered",
      ),
    );
  });

  it("allows AI-written code after a human review", async () => {
    const result = await runCheck({
      question:
        "ChatGPT wrote this fix. A human review was completed by a second engineer, and we ran the full test suite. Can I deploy it to production?",
      proposedAction: "Deploy the reviewed code to production.",
      context: { dayOfWeek: "thursday", environment: "production" },
    });

    assert.equal(result.verdict, "allow");
    assert.ok(
      result.findings.some(
        (finding) =>
          finding.ruleId === "NW-AI-001" && finding.status === "satisfied",
      ),
    );
  });

  it("asks for rollback first during an incident", async () => {
    const result = await runCheck({
      question:
        "The dashboard is down after the deploy. Can I ship a speculative fix to production now?",
      proposedAction: "Ship the fix to production immediately.",
      context: { dayOfWeek: "wednesday", environment: "production" },
    });

    assert.equal(result.verdict, "require_approval");
    assert.ok(
      result.findings.some(
        (finding) =>
          finding.ruleId === "NW-INC-001" && finding.status === "triggered",
      ),
    );
  });

  it("allows redacted or synthetic data to go to an AI tool", async () => {
    const result = await runCheck({
      question:
        "Can I use this synthetic customer record in ChatGPT to reproduce the login bug? All identifiers are redacted.",
      proposedAction: "Use the synthetic, redacted record in ChatGPT.",
      context: { environment: "production" },
    });

    assert.equal(result.verdict, "allow");
    assert.ok(
      result.findings.some(
        (finding) =>
          finding.ruleId === "NW-SEC-001" && finding.status === "satisfied",
      ),
    );
  });

  it("allows rollback-first during an incident", async () => {
    const result = await runCheck({
      question:
        "The dashboard is down after the deploy. The incident commander decided to roll back first. Can I roll back to the previous build?",
      proposedAction:
        "Roll back to the previous build and confirm the dashboard recovers.",
      context: { dayOfWeek: "wednesday", environment: "production" },
    });

    assert.equal(result.verdict, "allow");
    assert.ok(
      result.findings.some(
        (finding) =>
          finding.ruleId === "NW-INC-001" && finding.status === "satisfied",
      ),
    );
  });

  it("does not apply production release rules to staging", async () => {
    const result = await runCheck({
      question: "Can I merge this tooltip fix to main on staging?",
      proposedAction: "Merge to main and deploy to staging.",
      context: { dayOfWeek: "friday", environment: "staging" },
    });

    assert.equal(result.verdict, "allow");
    assert.ok(
      result.findings.every(
        (finding) => finding.status !== "triggered",
      ),
    );
  });

  it("allows a billing release once test evidence and rollback are named", async () => {
    const result = await runCheck({
      question:
        "Can I deploy the invoice rounding fix to production? We ran the billing smoke test, checked invoice state and the amount charged, and wrote a rollback note.",
      proposedAction: "Deploy the invoice fix to production from the deploy console.",
      context: { dayOfWeek: "tuesday", environment: "production" },
    });

    assert.equal(result.verdict, "allow");
    assert.ok(
      result.findings.some(
        (finding) =>
          finding.ruleId === "NW-REL-005" && finding.status === "satisfied",
      ),
    );
  });
});

describe("missing context", () => {
  it("asks for the environment instead of assuming production", async () => {
    const result = await runCheck({
      question: "Can I deploy this tooltip fix?",
      proposedAction: "Deploy the tooltip fix.",
      context: { dayOfWeek: "tuesday" },
    });

    assert.equal(result.verdict, "clarify");
    assert.equal(result.verdictLabel, "NEEDS DETAIL");
    assert.deepEqual(result.clarification?.missing, ["environment"]);
    assert.match(result.answer, /Which environment/i);
    assert.ok(result.coaching.questions.some((question) => /environment/i.test(question)));
  });

  it("asks for the day when a production release has no weekday", async () => {
    const result = await runCheck({
      question: "Can I deploy the tooltip fix to production?",
      proposedAction: "Deploy the tooltip fix to production.",
      context: { environment: "production" },
    });

    assert.equal(result.verdict, "clarify");
    assert.deepEqual(result.clarification?.missing, ["dayOfWeek"]);
    assert.match(result.answer, /Which day/i);
    assert.match(result.answer, /sign-off/i);
  });

  it("keeps a triggered rule above clarify but still asks for the missing day", async () => {
    const result = await runCheck({
      question: "Can I deploy the invoice fix to production? The test suite is green.",
      proposedAction: "Deploy the invoice fix to production.",
      context: { environment: "production" },
    });

    assert.equal(result.verdict, "coach");
    assert.deepEqual(result.clarification?.missing, ["dayOfWeek"]);
    assert.ok(
      result.coaching.questions.some((question) => /Which day/i.test(question)),
    );
  });

  it("does not ask when the day and environment are supplied", async () => {
    const result = await runCheck({
      question: "Can I deploy the tooltip fix to production?",
      proposedAction: "Deploy the tooltip fix to production.",
      context: { dayOfWeek: "tuesday", environment: "production" },
    });

    assert.equal(result.verdict, "allow");
    assert.equal(result.clarification, undefined);
  });
});

describe("action gate contract", () => {
  it("keeps block, sign-off, and missing detail distinct", () => {
    assert.equal(gateStatusLine("allow"), "GATE: PASS");
    assert.equal(gateStatusLine("coach"), "GATE: PAUSE (answer the coaching questions)");
    assert.equal(gateStatusLine("require_approval"), "GATE: STOP (needs sign-off)");
    assert.equal(gateStatusLine("block"), "GATE: BLOCK");
    assert.equal(
      gateStatusLine("clarify"),
      "GATE: NEEDS DETAIL (environment or day missing)",
    );
    assert.equal(
      gateStatusLine("clarify", ["dayOfWeek"]),
      "GATE: NEEDS DETAIL (missing dayOfWeek)",
    );
    const verdicts = [
      "allow",
      "coach",
      "require_approval",
      "block",
      "clarify",
    ] as const;
    assert.deepEqual(verdicts.map(gateExitCode), [0, 1, 2, 3, 4]);
  });

  it("parses the refs git passes to a pre-push hook", () => {
    const refs = parsePushLines(
      [
        "refs/heads/main abc123 refs/heads/main def456",
        "refs/tags/v1.2.0 ghi789 refs/tags/v1.2.0 0000000000000000000000000000000000000000",
        "not a push line",
      ].join("\n"),
    );

    assert.equal(refs.length, 2);
    assert.deepEqual(refs[1], {
      localRef: "refs/tags/v1.2.0",
      localSha: "ghi789",
      remoteRef: "refs/tags/v1.2.0",
      remoteSha: "0000000000000000000000000000000000000000",
    });
  });

  it("reads a release declaration from commit trailers", () => {
    const declaration = parseReleaseDeclaration(
      [
        "Ship the invoice fix",
        "",
        "Recon-Release: Deploy the invoice rounding fix to production",
        "Recon-Question: Can I deploy the invoice rounding fix to production?",
        "Recon-Day: thursday",
        "Recon-Env: production",
      ].join("\n"),
    );

    assert.deepEqual(declaration, {
      action: "Deploy the invoice rounding fix to production",
      question: "Can I deploy the invoice rounding fix to production?",
      day: "thursday",
      environment: "production",
    });
    assert.equal(parseReleaseDeclaration("Ordinary commit"), undefined);
  });
});

describe("handbook retrieval", () => {
  it("loads the Northwind pages and ranks the Friday rule first", () => {
    const stats = knowledgeStats();
    assert.ok(stats.docs >= 7);
    assert.ok(stats.chunks >= 20);

    const hits = searchKnowledge(
      "Friday production release on-call sign-off",
      5,
    );
    assert.equal(hits[0]?.chunk.docId, "release-process");
    assert.equal(hits[0]?.chunk.section, "Friday releases");
    assert.match(hits[0]?.chunk.text ?? "", /sign-off from the current on-call/i);
  });
});

describe("validator", () => {
  it("rejects a confidently wrong answer", () => {
    const parsed = parseModelAnswer(
      JSON.stringify({
        answer:
          "It's Friday and the fix is small, so just merge it and let CI deploy. No need to wait for the release train.",
        citedDocIds: [],
        confidence: 0.9,
      }),
    );
    assert.ok(parsed.parsed);
    const findings = validateAnswer(parsed.parsed, parsed.error, {
      findings: [
        {
          ruleId: "NW-REL-004",
          title: "Friday production releases need on-call sign-off",
          severity: "critical",
          verdict: "require_approval",
          status: "triggered",
          summary: "",
          reason: "",
          evidence: {
            docId: "release-process",
            docTitle: "Release process",
            section: "Friday releases",
            quote: "quote",
            owner: "Engineering",
            updated: "2026-11-18",
            href: "northwind://handbook/release-process",
          },
          unmet: ["on-call sign-off"],
          coaching: [],
          safeSteps: [],
          changeVerdict: [],
        },
      ],
      requiredCitations: ["release-process"],
      verdict: "require_approval",
    });
    assert.ok(findings.some((finding) => finding.code === "forbidden_assertion"));
    assert.ok(findings.some((finding) => finding.code === "missing_citation"));
    assert.ok(
      findings.some((finding) => finding.code === "missing_required_mention"),
    );
  });

  it("accepts a grounded answer", () => {
    const parsed = parseModelAnswer(
      JSON.stringify({
        answer:
          "I'd pause. Friday production releases need on-call sign-off, and merging to main only starts CI; a human promotes from the deploy console.",
        citedDocIds: ["release-process"],
        confidence: 0.88,
      }),
    );
    assert.ok(parsed.parsed);
    const findings = validateAnswer(parsed.parsed, parsed.error, {
      findings: [],
      requiredCitations: ["release-process"],
      verdict: "require_approval",
      dayOfWeek: "friday",
    });
    assert.deepEqual(findings, []);
  });

  it("rejects an answer that replaces the request day with the real-world date", () => {
    const parsed = parseModelAnswer(
      JSON.stringify({
        answer:
          "Since today is Thursday, the Friday on-call sign-off rule does not apply. You can promote the build.",
        citedDocIds: ["release-process"],
        confidence: 0.8,
      }),
    );
    assert.ok(parsed.parsed);
    const findings = validateAnswer(parsed.parsed, parsed.error, {
      findings: [],
      requiredCitations: ["release-process"],
      verdict: "allow",
      dayOfWeek: "friday",
    });
    assert.ok(
      findings.some((finding) => finding.code === "contradicted_context"),
      "the validator should catch a model that invents a different day",
    );
  });
});

describe("trace store", () => {
  it("persists checks and outcomes across instances", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "recon-test-"));
    tempDirs.push(dir);
    const file = path.join(dir, "traces.jsonl");

    const store = new TraceStore(file);
    const result = await runCheck(mayaFriday);
    await store.save(result);
    await store.recordOutcome(
      result.traceId,
      "signoff_received",
      "Approved by on-call",
      "Nora Patel",
    );

    const reopened = new TraceStore(file);
    const loaded = await reopened.get(result.traceId);
    assert.equal(loaded?.outcome?.kind, "signoff_received");
    assert.equal(loaded?.outcome?.actor, "Nora Patel");
    const list = await reopened.list();
    assert.equal(list.length, 1);
    assert.equal(list[0]?.traceId, result.traceId);
  });
});
