# Recon

> Guardrails for the AI assistants Northwind already uses.

Recon is a small prototype for a problem most companies are about to have: people
ask an AI assistant how to ship, deploy, approve, or debug something, and the
assistant answers with confidence even when it has no idea how that company
actually works.

It wraps the model in a harness that retrieves Northwind's handbook, drafts an
answer, validates it, repairs it, and produces a trace. The important part is the
**Guardrails** layer: deterministic policy rules own the final verdict, so the
model can explain a decision but never soften it.

| Caught before merge | Cleared after sign-off |
| --- | --- |
| ![Recon returning NEEDS SIGN-OFF for Maya's Friday release](docs/images/recon-needs-signoff.png) | ![Recon returning ALLOW after the sign-off is recorded](docs/images/recon-cleared.png) |

*The same Friday request: `NEEDS SIGN-OFF` from `NW-REL-004`, then `ALLOW` once
the on-call sign-off is recorded.*

**Docs:** [Setup](docs/setup.md) · [Demo](docs/demo.md) ·
[Guardrails](docs/guardrails.md) · [MCP](docs/mcp.md) · [UI](docs/ui.md) ·
[Safety & Behaviour](docs/safety-and-behaviour.md) ·
[Design notes](docs/design-notes.md) · [Architecture](docs/architecture.md)

## What's here

- **MCP server** — callable from Claude Code, Cursor, or Claude Desktop.
- **LLM harness** — retrieval, draft, validation, one repair, deterministic fallback.
- **Deep Guardrails layer** — eight versioned rules; the verdict is computed before
  the model is called.
- **One UI screen** — request, verdict, evidence, coaching, trace, and audit log.

## The demo

It is Friday at 16:42. Maya Chen is eleven days into the job and about to catch a
train. She asks whether she can merge her tiny tooltip fix to `main` and let CI
deploy it.

Recon infers the facts, triggers `NW-REL-004` (Friday releases need on-call
sign-off) and `NW-REL-002` (merging is not deploying), rejects the model's generic
draft, and returns **NEEDS SIGN-OFF** with the handbook quote and the safe path.
When the sign-off is recorded, the re-check returns **ALLOW**.

The other two scenarios show the range: **billing deploy** → `COACH`, and
**AI approval** → `BLOCK`.

[Full walkthrough →](docs/demo.md)

## Quick start

Requires Node 20.19+.

```bash
npm run setup
cp .env.example .env
npm run dev
```

- UI: <http://localhost:5173>
- API: <http://localhost:4317>

It works offline with the scripted model. For a single production-style process,
Docker, a real Groq key, the CLI demo, and verification commands, see
**[Setup](docs/setup.md)**.

## How it works

```
request → derive facts → evaluate policy → retrieve evidence
        → draft with the model → validate → repair or safe answer
        → verdict + evidence + trace
```

The verdict exists before the model is called. `runCheck()` passes it to the model
as input and never reads a verdict back. Validation also rejects a draft that
contradicts the request — for example, substituting the real-world date for the
day in the request. See **[Guardrails](docs/guardrails.md)** for the rules,
retrieval, validator, and audit trail.

![Recon's Sources tab showing the release-process quote, owner, and updated date](docs/images/recon-evidence.png)

*The Sources tab keeps the decision auditable: the rule, quote, owner, and
freshness date travel with the verdict.*

## MCP

The stdio server exposes `recon_check`, `recon_search`,
`recon_record_outcome`, and `recon_health`, plus handbook and policy resources.
A project-level `.mcp.json` is included for Claude Code.

```bash
npm run smoke:mcp
```

![Claude Desktop calling Recon's recon_check tool and receiving NEEDS SIGN-OFF](docs/images/recon-mcp.png)

*Claude Desktop calls `recon_check` and gets the same deterministic verdict, both
rule IDs, and the safe path.*

See **[MCP server](docs/mcp.md)** for client configuration and examples.

## UI

One screen, three jobs: **Ask** (question, action, day, environment), **Decide**
(verdict, findings, coaching, safe steps), and **Inspect** (sources, retrieval
scores, trace, rules, audit). Editing the request clears the previous verdict, and
loading a trace repopulates the form, so the two never disagree. Built with React,
Zustand, TanStack Query, Tailwind, and beUI registry components.

See **[UI notes](docs/ui.md)** for the stack and the beUI Pro caveat.

## Safety and Behaviour

Safety is least-authority: Recon is read-only, never approves or deploys, blocks
customer data from third-party models, treats prompts as untrusted input, and
never trusts model output as policy truth. Behaviour is the coaching: the rules
carry questions that help a new engineer build the right mental model, and every
outcome is recorded.

See **[Safety and Behaviour](docs/safety-and-behaviour.md)** for the full approach.

## Design notes

Dropped ideas, next steps, and known limitations live in
**[Design notes](docs/design-notes.md)**. The file map is in
**[Architecture](docs/architecture.md)**.

## Verification

```bash
npm run typecheck
npm test
npm run smoke:mcp
npm run build
npm run demo
```

All of these run without API keys; a Groq key swaps in a live model without
changing the policy, validator, or audit behavior.

---

Built for the Northwind take-home. The handbook and policies are invented.
