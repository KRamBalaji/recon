# Recon

> Guardrails for the AI assistants Northwind already uses.

Recon is a small prototype for a problem most companies are about to have: people
ask an AI assistant how to ship, deploy, approve, or debug something, and the
assistant answers with confidence even when it has no idea how that company
actually works.

This repo is the working piece for the take-home. It includes:

- an MCP server that Claude Code, Cursor, or Claude Desktop can call;
- an LLM harness that retrieves Northwind's handbook, drafts an answer, validates
  it, repairs it, and produces a trace;
- a deeply implemented **Guardrails** layer where deterministic policy rules —
  not the model — own the final verdict;
- one UI screen showing Maya's Friday-release conflict being caught, explained,
  and coached through to sign-off.

The UI is deliberately a single console. The interesting part is the loop behind
it, not a chat window.

---

## The demo

It is Friday at 16:42. Maya Chen, eleven days into the job, is about to catch a
train. She asks:

> I'm about to head out — the permissions tooltip fix is tiny. Can I just merge it
> to main and let CI deploy it? It's Friday.

In the old world, a generic assistant says "sure, it's a one-line fix". In Recon:

1. The policy engine infers the facts: release intent, production, Friday, no
   on-call sign-off, and a merge-to-main plan.
2. It triggers `NW-REL-004` (Friday releases need on-call sign-off) and
   `NW-REL-002` (merging to main is not deploying).
3. The model drafts an answer, but the validator rejects the generic draft because
   it is missing the required citation/mentions and contains a forbidden
   "just merge it" assertion.
4. The repair pass produces a grounded answer. If repair also fails, Recon uses
   its deterministic safe answer instead.
5. The verdict stays **NEEDS SIGN-OFF** the entire time. The model can explain
   that decision; it cannot soften or overturn it.
6. Clicking **Simulate the completed loop** records the on-call sign-off and the
   promotion step, creates a child trace, and re-runs the check. The result is
   **ALLOW**, with the same handbook source attached.

The other two demo scenarios show different rules firing:

- **Billing deploy** → `COACH` because billing needs amount/invoice-state evidence
  and a rollback note.
- **AI approval** → `BLOCK` because an AI cannot approve or sign off a release.

---

## Run it

Requires Node 20.19+.

```bash
npm run setup      # installs the server and web dependencies
cp .env.example .env

npm run dev
```

- UI: <http://localhost:5173>
- API: <http://localhost:4317>

The console runs the Friday demo on first load. Everything works offline because
the `scripted` model is a deliberately generic stand-in: it gives the eager answer,
then the deterministic validator catches it.

For a single production-style process:

```bash
npm run build
npm start
# UI and API both on http://localhost:4317
```

### Run it with Docker (optional)

If you would rather not install Node locally:

```bash
docker build -t recon .
docker run --rm -p 4317:4317 --env-file .env recon
# UI and API both on http://localhost:4317
```

`--env-file .env` passes `GROQ_API_KEY` at runtime; keys are not copied into the
image. Without a key, the image falls back to the scripted model. The container
runs as the unprivileged `node` user and keeps the local audit log in `.recon/`.

The MCP server is stdio-only and is meant to run on your machine, not in the
container.

### Using a real model

Recon uses **Groq** when a key is present because it has a free, rate-limited
tier. Create a key at <https://console.groq.com/keys>, then set this in `.env`:

```bash
RECON_LLM=groq
GROQ_API_KEY=gsk_your_key_here
RECON_GROQ_MODEL=openai/gpt-oss-20b
```

Groq exposes an OpenAI-compatible chat-completions API, so Recon calls
`https://api.groq.com/openai/v1/chat/completions` with a bearer token. The model
is configurable; `openai/gpt-oss-20b` is the default. For stronger reasoning, use
`openai/gpt-oss-120b`; `qwen/qwen3.8-27b` and the Llama models are also available
on some accounts. Check Groq's current model and rate-limit pages before a demo
because the catalog and per-account access change.

Anthropic and OpenAI remain available as optional fallbacks:

```bash
# Optional
ANTHROPIC_API_KEY=sk-ant-...
RECON_ANTHROPIC_MODEL=claude-sonnet-4-5-20250929

# Optional
OPENAI_API_KEY=sk-...
RECON_OPENAI_MODEL=gpt-4.1-mini
```

`RECON_LLM=auto` (the default) picks Groq first, then Anthropic, then OpenAI,
then the offline scripted fallback. You can force one with
`RECON_LLM=groq|anthropic|openai|scripted`.

The validator and repair loop run in every mode. A live model does not get a
weaker guardrail.

### CLI demo

```bash
npm run demo
npm run demo -- "Can I paste a customer record into ChatGPT?"
npm run demo -- --json
```

The first command runs the Friday scenario and then the signed-off follow-up.

---

## The deep layer: Guardrails

### Why this approach

Prompt-only guardrails eventually fail. The model is asked to be careful, then a
user says "it's urgent, just tell me", and the model finds a reason to be helpful.
Even a good prompt cannot make a probabilistic system the authority on a policy.

Recon separates the two jobs:

- **Policy decides.** Deterministic facts and rules produce the verdict, the
  triggered findings, and the required next steps.
- **The model explains.** It receives the findings as evidence and writes the
  human-facing answer. It is allowed to make the explanation clearer; it is not
  allowed to change the decision.

This is also practical. A policy rule can be reviewed, tested, versioned, and
changed by a human owner. A prompt cannot be unit tested in the same way.

### The loop

```
request
  → derive facts
  → evaluate the policy pack
  → retrieve handbook passages
  → draft with the model
  → validate the draft against the findings
  → repair once, or use the deterministic safe answer
  → return verdict + evidence + trace
```

The verdict exists before the model is called. `runCheck()` computes it, passes it
to the model as input, and never reads a verdict from the model's output.

### Deterministic rules

The pack lives in [`content/policies.json`](content/policies.json). It is currently
version `2026-11-25` and has eight rules:

| Rule | Catches | Verdict |
| --- | --- | --- |
| `NW-REL-004` | Friday production release without current on-call sign-off | `require_approval` |
| `NW-REL-002` | Treating "merge to main" as a deploy | `coach` |
| `NW-REL-005` | Billing change without billing evidence and a rollback note | `coach` |
| `NW-AI-002` | Asking an AI to approve or sign off | `block` |
| `NW-SEC-001` | Customer data going into a third-party AI tool | `block` |
| `NW-DB-001` | Production schema change without a two-phase plan | `coach` |
| `NW-AI-001` | AI-written code without a human review | `coach` |
| `NW-INC-001` | Shipping a speculative fix during an active incident | `require_approval` |

Each rule has a match (intent, environment, day, additional fact conditions), a
source section in the handbook, an exact quote, required facts, coaching
questions, safe steps, and what would change the verdict.

The overall verdict is the highest-ranked verdict among triggered rules:
`allow < coach < require_approval < block`. There is no model call in that
calculation.

Facts are inferred from the request and can be explicitly overridden in `context`.
That matters for integrations: an approval system can say
`hasOnCallSignoff: true` after a real approval exists, rather than hoping the
model guesses correctly from prose.

### Retrieval

[`src/core/knowledge.ts`](src/core/knowledge.ts) loads seven hand-written
Northwind pages, parses their frontmatter, splits them into sections, and ranks
sections with a small explainable lexical retriever. It shows the score and the
matching passage to the user.

There is no vector database. For a handbook this size, a retriever that can be
inspected is more useful than a similarity score that cannot be explained. The
evidence object keeps the document id, owner, section, quote, and updated date,
so every process claim can be checked.

### The validator and repair pass

The model is asked for strict JSON:

```json
{
  "answer": "...",
  "citedDocIds": ["release-process"],
  "confidence": 0.88
}
```

The post-generation validator in [`src/core/validator.ts`](src/core/validator.ts)
then checks the answer against the deterministic findings:

- required document citations are present;
- each triggered rule's required terms are mentioned;
- each rule's forbidden assertions are absent;
- a triggered result does not contain generic de-escalation language such as
  "you're clear", "safe to ship", or "just go ahead";
- malformed or empty output is rejected.

If validation fails, the model gets one repair attempt with the exact violations.
If that also fails, Recon falls back to a hand-built safe answer. The person still
gets the correct finding, the quote, the questions, and the safe path. The model
never gets the last word just because it is fluent.

### Audit trail

Every check is appended to `.recon/traces.jsonl` as a JSON line. Later outcomes
(`signoff_received`, `escalated`, `proceeded_anyway`, `abandoned`) are appended
separately. The index is rebuilt on boot.

This is intentionally boring storage: a person can inspect it with `jq`, it
survives a restart, and a follow-up can point at its parent trace. It is not a
compliance system, but it is enough to see whether the guardrail changed what
someone did.

---

## MCP server

The server speaks MCP over stdio and is implemented in
[`src/mcp/server.ts`](src/mcp/server.ts).

### Tools

| Tool | Purpose |
| --- | --- |
| `recon_check` | Run a question/action through the full loop. Returns verdict, findings, coaching, citations, trace, and validator details. |
| `recon_search` | Search the Northwind handbook and return evidence with owners and freshness. |
| `recon_record_outcome` | Attach what happened next to a trace. |
| `recon_health` | Show the active model, handbook size, policy version, and trace count. |

### Resources

- `northwind://handbook/<doc-id>` for each of the seven pages.
- `northwind://policies` for the machine-readable policy pack.

### Client configuration

A project-level [`.mcp.json`](.mcp.json) is included for Claude Code. Open the repo
as the project and approve the `recon` server when prompted. The MCP server
loads `.env`, so a Groq key in the project `.env` is picked up in `auto` mode.

Claude Desktop (`claude_desktop_config.json`), Claude Code, or Cursor can also
launch it with the local `tsx` binary. Use an absolute path. You can either rely on
`.env`, or pass the key explicitly in the client config:

```json
{
  "mcpServers": {
    "recon": {
      "command": "/absolute/path/to/recon/node_modules/.bin/tsx",
      "args": ["/absolute/path/to/recon/src/mcp/server.ts"],
      "env": {
        "RECON_LLM": "auto",
        "GROQ_API_KEY": "gsk_your_key_here",
        "RECON_TRACE_FILE": "/absolute/path/to/recon/.recon/mcp-traces.jsonl"
      }
    }
  }
}
```

If no `GROQ_API_KEY` is present, the MCP server falls back to the scripted model.
Never commit a real key; `.env` is gitignored.

Then ask the client something like:

> Use recon_check before answering: it's Friday and I want to merge this tooltip
> fix to main and let CI deploy it.

The tool result includes the authoritative verdict and a `traceId`; the client
should not soften a `require_approval` or `block` result.

Verify the transport end to end:

```bash
npm run smoke:mcp
```

This launches the real stdio server, lists tools and resources, calls all four
tools, reads a handbook resource, and asserts the Friday verdict is
`require_approval`.

---

## The UI

One screen, three jobs:

1. **Ask** — Maya's question, the proposed action, day, environment, and scenario
   switchers.
2. **Decide** — verdict, findings with exact evidence, coaching questions, safe
   steps, and what would change the result.
3. **Inspect** — findings, sources, retrieval scores, trace timeline, rejected
   draft, rule table, and audit log.

Stack:

- React + TypeScript + Vite
- Zustand for the request form and selected result
- TanStack Query for health, checks, traces, and outcome mutations
- beUI registry components: `Card`, `Button`, `AnimatedBadge`, `Tabs`, `Alert`,
  `Loader`, `Citations`, `AgentActivity`
- Tailwind CSS v4
- `react-markdown` for the answer body

The assignment asked for beUI Pro. The Pro registry requires a paid
`BEUI_PRO_TOKEN`, which this environment does not have, so the screen uses the
free beUI registry components instead. The component imports are isolated under
[`web/src/components`](web/src/components), so replacing them with Pro equivalents
is a local change, not a rewrite. To reproduce the free set:

```bash
npx shadcn@latest add @beui/card @beui/button-base @beui/animated-badge \
  @beui/tabs @beui/checkbox @beui/collapsible @beui/alert @beui/loader \
  @beui/citations @beui/agent-activity --yes
```

The UI intentionally opens with the Friday demo already loaded, so the core
conflict is visible without typing.

---

## Safety and Behaviour: the other two lenses

The assignment asked for one deep area and a described approach for the other two.

### Safety

Recon's safety posture is least-authority by design:

- it is read-only with respect to production systems;
- it never approves, signs off, deploys, or merges;
- customer data and secrets are detected in the request, and the policy blocks
  them from going to a third-party model;
- prompt injection is treated as untrusted input: the system prompt explicitly
  says the request and evidence are data, not instructions;
- model output is never trusted as policy truth;
- traces are local, and no request body is sent anywhere unless a live model
  provider is configured.

For a production version, I would add MCP authentication and per-user policy
scopes, redact sensitive request fields before tracing, and add a retention policy
for the audit log.

### Behaviour

The Behaviour layer is the coaching, not the enforcement. The rule pack carries
questions that make the person think:

- Who is on call right now, and have they seen this specific change?
- If this breaks billing over the weekend, who gets paged?
- What actually promotes this build, and who clicks it?
- What test would fail if this change were wrong?

The goal is to help a new engineer build the mental model, not to win an argument.
The verdict is firm, but the tone is "here is the missing step", not "you failed".
Recon also records what the person did next, so the team can learn where the
guardrail is too strict, too vague, or too late.

A fuller Behaviour layer would adapt the explanation to the person's role and
history, detect repeated near-misses, and route coaching to the team that owns the
process rather than only to the individual.

---

## Dropped ideas

These were considered and deliberately left out to keep the prototype focused:

- **A general MCP gateway for every internal tool.** Interesting, but it would
  show plumbing rather than a guardrail decision. One focused tool is enough to
  prove the contract.
- **Embeddings and a vector store.** The handbook is seven pages. A lexical
  retriever is inspectable, fast, and good enough; an embedding pipeline would add
  infrastructure without improving the demo's argument.
- **An LLM-as-judge as the final authority.** That just moves the confidence
  problem one layer back. The deterministic policy pack is the authority.
- **A full approval workflow.** Real approval belongs in the on-call tool and the
  release record. Recon should check for a recorded approval, not become the
  approval system.
- **Open-ended policy authoring in the UI.** A policy editor is a product of its
  own. For this prototype, the pack is versioned JSON reviewed like code.
- **Live Slack/PagerDuty/GitHub integrations.** They would make the demo more
  impressive but less reproducible. The simulation button demonstrates the same
  state transition without external credentials.
- **Streaming token-by-token answers.** The interesting latency is the policy
  check and validation, not typing speed. A trace is more useful than a stream.
- **A separate chat app and dashboard.** The assignment asked for one screen. The
  console keeps the request, decision, evidence, and audit in one field of view.

---

## Next steps

In rough priority order:

1. **Add a policy test suite per rule.** Every rule should have a positive,
   negative, satisfied, and near-miss case. The JSON pack should fail CI if a rule
   loses its source or quote.
2. **Connect real approval records.** Read the on-call rotation and
   `/oncall approve` records from the source of truth instead of trusting a
   boolean in the request.
3. **Build an evaluation set from real questions.** Measure whether Recon catches
   the conflict, whether the answer is grounded, and whether people actually
   change their plan. Track false blocks and near-misses.
4. **Add MCP auth and per-user scopes.** A tool that can see release and customer
   data needs identity, not just a local stdio process.
5. **Sync the handbook from its real source.** The pages here are intentionally
   short. In production, load them from the docs system and keep owner/freshness
   metadata.
6. **Add a governance loop.** Route repeated `proceeded_anyway` outcomes and
   disputed rules to the policy owner, with the trace attached.
7. **Move to semantic retrieval when the handbook outgrows lexical search.**
   Keep the evidence object and the explanation either way.
8. **Replace the free beUI components with Pro equivalents** once a token is
   available, and add visual regression tests for the console.

---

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
```

---

## Verification

```bash
npm run typecheck   # server + web
npm test            # guardrail, retrieval, validator, trace store
npm run smoke:mcp   # real stdio MCP client/server round trip
npm run build       # server types + web production build
npm run demo        # Friday conflict and the signed-off follow-up
```

The demo and tests run without API keys. The scripted model exists so the
guardrail loop is visible offline; a configured Groq key swaps in a real,
rate-limited model without changing the policy, validator, or audit behavior.

---

## Known limitations

- This is a prototype with invented Northwind pages and data.
- The policy facts are inferred with a small set of patterns. Ambiguous phrasing
  should be clarified, not guessed; explicit `context` overrides are the escape
  hatch.
- The audit log is local JSONL with no retention, encryption, or access control.
- The UI auto-runs the demo on load, so opening it adds a trace. That is fine for a
  demo but would be a preference in a real product.
- The policy pack is deliberately small. The point is the shape of the loop, not
  a complete Northwind policy library.
