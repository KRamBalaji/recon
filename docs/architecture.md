# Architecture

[← Back to README](../README.md)

## Project layout

```
content/
  northwind/              seven short handbook pages
  policies.json           deterministic policy pack
src/
  core/
    harness.ts            retrieve → draft → validate → repair → verdict
    policy.ts             fact derivation and rule evaluation
    knowledge.ts          handbook loader and lexical retrieval
    validator.ts          post-generation guardrail
    llm.ts                Groq, Anthropic, OpenAI, scripted clients
    answer.ts             safe deterministic answer templates
    trace-store.ts        JSONL audit log
    scenarios.ts          Maya, billing, approval, sign-off follow-up
  api/server.ts           Express API and built UI host
  mcp/server.ts           MCP stdio server
  cli/demo.ts             terminal demo
web/
  src/App.tsx             the single console
  src/components/recon/   request, verdict, evidence, audit panels
  src/store/recon.ts      Zustand state
  src/lib/api.ts          TanStack Query client
tests/recon.test.ts       guardrail, retrieval, validator, trace tests
scripts/mcp-smoke.ts      real stdio MCP smoke test
docs/                     setup, demo, guardrails, MCP, UI, and design notes
```

## Request lifecycle

The API and MCP server both call the same `runCheck()` harness, so the UI, the
CLI, and an AI client all get the same deterministic verdict. The API serves the
built console from `web/dist`; the MCP server is stdio-only.

See [Guardrails](guardrails.md) for the loop and [Setup](setup.md) for how to run
each surface.
