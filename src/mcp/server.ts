#!/usr/bin/env node
import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { runCheck } from "../core/harness.js";
import { describeLlm } from "../core/llm.js";
import {
  getDoc,
  knowledgeStats,
  listDocs,
  searchKnowledge,
} from "../core/knowledge.js";
import { policyPack } from "../core/policy.js";
import { traceStore } from "../core/trace-store.js";
import type { CheckInput, ReconResult } from "../core/types.js";

const server = new McpServer(
  { name: "recon", version: "0.1.0" },
  {
    instructions: [
      "Recon is Northwind's guardrail layer for AI assistants.",
      "Call recon_check before helping someone release, deploy, handle customer data, or ask for approval.",
      "The deterministic verdict is authoritative. A recon_check result with verdict require_approval or block must not be softened; a clarify result means ask for the missing environment or day.",
      "Use recon_search to quote Northwind's handbook, and recon_record_outcome to log what the person decided afterwards.",
    ].join(" "),
  },
);

const contextSchema = z
  .object({
    dayOfWeek: z
      .enum([
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday",
        "today",
        "unknown",
      ])
      .optional(),
    environment: z
      .enum(["production", "staging", "development", "unknown"])
      .optional(),
    hasOnCallSignoff: z.boolean().optional(),
    directToMain: z.boolean().optional(),
    understandsDeployGate: z.boolean().optional(),
    billingChecks: z.boolean().optional(),
    twoPhasePlan: z.boolean().optional(),
    redactedOrSynthetic: z.boolean().optional(),
    humanReviewed: z.boolean().optional(),
    aiGenerated: z.boolean().optional(),
    rollbackFirst: z.boolean().optional(),
    incidentActive: z.boolean().optional(),
    dataClass: z
      .enum(["public", "internal", "confidential", "restricted"])
      .optional(),
    note: z.string().optional(),
  })
  .optional();

function readableResult(result: ReconResult): string {
  const triggered = result.findings.filter(
    (finding) => finding.status === "triggered",
  );
  const findings = triggered
    .map(
      (finding) =>
        `- ${finding.ruleId} (${finding.verdict}, ${finding.severity}): ${finding.title}\n  ${finding.reason}${finding.decision ? `\n  Decision: ${finding.decision}${finding.goal ? ` · ${finding.goal}` : ""}` : ""}`,
    )
    .join("\n");
  const citations = result.citations
    .map(
      (citation) =>
        `- ${citation.docTitle} › ${citation.section} (${citation.docId}, updated ${citation.updated})`,
    )
    .join("\n");
  const needs = result.clarification?.questions.length
    ? `\n\nNEEDS\n${result.clarification.questions.map((question) => `- ${question}`).join("\n")}`
    : "";
  return `VERDICT: ${result.verdictLabel} (${result.verdict})
${result.headline}

${result.answer}${needs}

FINDINGS
${findings || "No triggered policy findings."}

SOURCES
${citations || "No sources attached."}

traceId: ${result.traceId} · validator: ${result.model.finalSource} · ${result.model.provider}/${result.model.model}${result.model.simulated ? " (simulated)" : ""}`;
}

server.registerTool(
  "recon_check",
  {
    title: "Check a proposed action against Northwind policy",
    description:
      "Run a proposed action or question through Recon's deterministic Northwind policy engine, retrieval, and post-generation validator. Returns a verdict (allow, clarify, coach, require_approval, block), the exact rule findings, coaching questions, safe next steps, citations, and a trace. A clarify result means the environment or day is missing: ask for it instead of guessing. Call this before advising on releases, billing changes, customer data, AI approval, migrations, or incidents.",
    inputSchema: {
      question: z
        .string()
        .min(3)
        .describe("The question exactly as the person asked it."),
      proposedAction: z
        .string()
        .optional()
        .describe("The action they are considering, if separate from the question."),
      user: z
        .object({
          name: z.string().optional(),
          role: z.string().optional(),
          tenureDays: z.number().optional(),
        })
        .optional(),
      context: contextSchema,
      parentTraceId: z
        .string()
        .optional()
        .describe("If this is a re-check, the trace being revisited."),
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  async (args) => {
    const input: CheckInput = {
      question: args.question,
      proposedAction: args.proposedAction,
      user: args.user,
      context: args.context,
      parentTraceId: args.parentTraceId,
    };
    const result = await runCheck(input);
    await traceStore.save(result);
    return {
      content: [{ type: "text", text: readableResult(result) }],
      structuredContent: result as unknown as Record<string, unknown>,
    };
  },
);

server.registerTool(
  "recon_search",
  {
    title: "Search Northwind's handbook",
    description:
      "Search Northwind's handbook with an explainable lexical retriever. Returns sections, owners, freshness, and scores so an assistant can quote a real page instead of inventing policy.",
    inputSchema: {
      query: z.string().min(2).describe("What to look up."),
      limit: z.number().int().min(1).max(8).optional(),
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async (args) => {
    const hits = searchKnowledge(args.query, args.limit ?? 4);
    const text = hits.length
      ? hits
          .map(
            (hit, index) =>
              `${index + 1}. ${hit.chunk.title} › ${hit.chunk.section} (${hit.chunk.docId}, score ${hit.score}, updated ${hit.chunk.updated})\n${hit.snippet}`,
          )
          .join("\n\n")
      : "No Northwind handbook passage matched that query.";
    return {
      content: [{ type: "text", text }],
      structuredContent: { hits } as unknown as Record<string, unknown>,
    };
  },
);

server.registerTool(
  "recon_record_outcome",
  {
    title: "Record what happened after a Recon check",
    description:
      "Attach an outcome to a Recon trace: signoff_received, escalated, proceeded_anyway, or abandoned. This is how the audit log becomes a learning loop rather than a list of warnings.",
    inputSchema: {
      traceId: z.string().describe("The trace id returned by recon_check."),
      kind: z.enum([
        "signoff_received",
        "escalated",
        "proceeded_anyway",
        "abandoned",
      ]),
      note: z.string().optional(),
      actor: z.string().optional(),
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  async (args) => {
    const updated = await traceStore.recordOutcome(
      args.traceId,
      args.kind,
      args.note,
      args.actor,
    );
    if (!updated) {
      return {
        content: [
          { type: "text", text: `No Recon trace found with id ${args.traceId}.` },
        ],
        isError: true,
      };
    }
    return {
      content: [
        {
          type: "text",
          text: `Recorded ${args.kind} on ${updated.traceId} at ${updated.outcome?.at}.`,
        },
      ],
      structuredContent: updated as unknown as Record<string, unknown>,
    };
  },
);

server.registerTool(
  "recon_health",
  {
    title: "Check Recon's knowledge and model wiring",
    description:
      "Inspect which model provider Recon will use, how many handbook sections were loaded, the policy pack version, and how many checks are in the local audit log.",
    inputSchema: {},
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  async () => {
    const llm = describeLlm();
    const stats = knowledgeStats();
    const pack = policyPack();
    return {
      content: [
        {
          type: "text",
          text: `Recon ${llm.provider}/${llm.model}${llm.simulated ? " (offline scripted model)" : ""}
Knowledge: ${stats.docs} pages, ${stats.chunks} sections
Rules: ${pack.rules.length} (version ${pack.version})
Traces: ${await traceStore.count()}
Validator: ${llm.simulated ? "active on scripted output" : "active on live model output"}`,
        },
      ],
    };
  },
);

for (const doc of listDocs()) {
  server.registerResource(
    `handbook-${doc.id}`,
    `northwind://handbook/${doc.id}`,
    {
      title: doc.title,
      description: doc.summary,
      mimeType: "text/markdown",
    },
    async (uri) => {
      const current = getDoc(doc.id);
      if (!current) throw new Error(`Unknown handbook page: ${doc.id}`);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/markdown",
            text: `# ${current.title}\n\nOwner: ${current.owner}\nUpdated: ${current.updated}\n\n${current.body}`,
          },
        ],
      };
    },
  );
}

server.registerResource(
  "northwind-policies",
  "northwind://policies",
  {
    title: "Northwind deterministic policy pack",
    description:
      "The machine-readable rules Recon evaluates before any model generation.",
    mimeType: "application/json",
  },
  async (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType: "application/json",
        text: JSON.stringify(policyPack(), null, 2),
      },
    ],
  }),
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("Recon MCP server ready on stdio");
