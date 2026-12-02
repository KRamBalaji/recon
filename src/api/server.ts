import "dotenv/config";
import { existsSync } from "node:fs";
import path from "node:path";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { describeLlm } from "../core/llm.js";
import { knowledgeStats, listDocs } from "../core/knowledge.js";
import { runCheck } from "../core/harness.js";
import { policyPack } from "../core/policy.js";
import { mayaFriday } from "../core/scenarios.js";
import { traceStore } from "../core/trace-store.js";
import type { CheckInput, Outcome } from "../core/types.js";

const app = express();
const started = Date.now();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", async (_req, res, next) => {
  try {
    const llm = describeLlm();
    const stats = knowledgeStats();
    const pack = policyPack();
    res.json({
      ok: true,
      llm,
      knowledge: stats,
      rules: { count: pack.rules.length, version: pack.version },
      traces: await traceStore.count(),
      uptimeSeconds: Math.round((Date.now() - started) / 1000),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/policies", (_req, res) => {
  res.json(policyPack());
});

app.get("/api/knowledge", (_req, res) => {
  res.json(
    listDocs().map((doc) => ({
      id: doc.id,
      title: doc.title,
      owner: doc.owner,
      updated: doc.updated,
      tags: doc.tags,
      summary: doc.summary,
      path: doc.path,
      body: doc.body,
    })),
  );
});

app.post("/api/check", async (req, res, next) => {
  try {
    const input = parseCheckInput(req.body);
    const result = await runCheck(input);
    await traceStore.save(result);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.get("/api/traces", async (req, res, next) => {
  try {
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(String(req.query.limit ?? "20"), 10) || 20),
    );
    res.json(await traceStore.list(limit));
  } catch (error) {
    next(error);
  }
});

app.get("/api/traces/:traceId", async (req, res, next) => {
  try {
    const trace = await traceStore.get(req.params.traceId);
    if (!trace) {
      res.status(404).json({ error: "Trace not found" });
      return;
    }
    res.json(trace);
  } catch (error) {
    next(error);
  }
});

app.post("/api/traces/:traceId/outcome", async (req, res, next) => {
  try {
    const kinds: Outcome["kind"][] = [
      "signoff_received",
      "escalated",
      "proceeded_anyway",
      "abandoned",
    ];
    const kind = req.body?.kind as Outcome["kind"];
    if (!kinds.includes(kind)) {
      res.status(400).json({
        error: `kind must be one of: ${kinds.join(", ")}`,
      });
      return;
    }
    const note = typeof req.body?.note === "string" ? req.body.note : undefined;
    const actor =
      typeof req.body?.actor === "string" ? req.body.actor : undefined;
    const updated = await traceStore.recordOutcome(
      req.params.traceId,
      kind,
      note,
      actor,
    );
    if (!updated) {
      res.status(404).json({ error: "Trace not found" });
      return;
    }
    res.json(updated);
  } catch (error) {
    next(error);
  }
});

app.get("/api/demo", (_req, res) => {
  res.json(mayaFriday);
});

const webDist = path.resolve(process.cwd(), "web/dist");
if (existsSync(webDist)) {
  app.use(express.static(webDist));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api/")) {
      next();
      return;
    }
    res.sendFile(path.join(webDist, "index.html"));
  });
}

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  const status = /question/i.test(message) ? 400 : 500;
  res.status(status).json({ error: message });
});

function parseCheckInput(body: unknown): CheckInput {
  if (!body || typeof body !== "object") {
    throw new Error("A JSON body with a question is required.");
  }
  const value = body as Record<string, unknown>;
  if (typeof value.question !== "string" || value.question.trim().length < 3) {
    throw new Error("The question must be at least 3 characters.");
  }
  const user =
    value.user && typeof value.user === "object"
      ? (value.user as CheckInput["user"])
      : undefined;
  const context =
    value.context && typeof value.context === "object"
      ? (value.context as CheckInput["context"])
      : undefined;
  return {
    question: value.question.trim(),
    proposedAction:
      typeof value.proposedAction === "string" && value.proposedAction.trim()
        ? value.proposedAction.trim()
        : undefined,
    user,
    context,
    parentTraceId:
      typeof value.parentTraceId === "string" ? value.parentTraceId : undefined,
  };
}

app.listen(Number(process.env.PORT ?? 4317), () => {
  const llm = describeLlm();
  console.error(
    `Recon API on http://localhost:${process.env.PORT ?? 4317} · ${llm.provider}/${llm.model}${llm.simulated ? " (offline)" : ""}`,
  );
});
