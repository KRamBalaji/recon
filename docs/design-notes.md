# Design notes

[← Back to README](../README.md)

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

## What broke along the way

These are the failures that changed the design, not just ideas we rejected:

- **The model replaced the request's day with the real-world date.** A Friday
  request came back as "since today is Thursday, the Friday rule does not apply."
  The verdict was still correct, but the explanation contradicted the context. We
  added a `contradicted_context` validator check and a regression test.
- **The UI kept a stale verdict after the request changed.** Changing the day left
  the old ALLOW on screen next to a Friday form. The fix was to clear the result
  on any visible edit and reload the form when a trace is opened.
- **An MCP client can soften the verdict.** The tool result is text; the host
  assistant writes the final answer. We stopped pretending the MCP server can
  enforce prose and moved the enforceable part to an action-layer gate. See
  [Enforcement and limits](enforcement.md).

## The open question: what haven't we thought of?

The brief asks what we haven't thought of. The honest list:

1. **Enforcement at the action layer.** A model can call Recon and ignore it.
   Repo instructions make the call likely; a gate makes the action conditional.
   The reference gate is a start, not a production control plane.
2. **The learning loop.** `proceeded_anyway` is recorded, but nothing routes a
   repeated outcome to the rule's owner yet. That is how a guardrail gets less
   strict, less vague, or less late over time.
3. **Identity and authority.** MCP is a local stdio process with no auth. A tool
   that can see release and customer data needs per-user scopes and an approval
   source of truth.
4. **Ambiguity.** Facts are inferred from phrasing. Recon now returns a
   `clarify` verdict with specific questions when the environment or day is
   missing, so release checks never guess. The next version should let the model
   propose facts, have deterministic code check them, and ask the person when the
   request is ambiguous instead of guessing. The still-open half of that question is
   whether the approval or sign-off stated in the request is real, which the current
   harness takes from an explicit `context` flag rather than trusting prose.

## Next steps

In rough priority order:

1. **Turn the rule tests into a full matrix.** Every rule already has at least one
   trigger test, and seven have a satisfied/allow test; `NW-AI-002` is block-only
   by design. Next: add positive, negative, satisfied, and near-miss cases for each
   rule, plus a CI matrix. The current mapping is in
   [Verification](verification.md).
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

## Known limitations

- This is a prototype with invented Northwind pages and data.
- The policy facts are inferred with a small set of patterns. Recon asks for the
  environment or day when a release leaves them open; other ambiguous evidence
  should still be sent via explicit `context` overrides, not guessed from prose.
- The audit log is local JSONL with no retention, encryption, or access control.
- The UI auto-runs the demo on load, so opening it adds a trace. That is fine for a
  demo but would be a preference in a real product.
- The policy pack is deliberately small. The point is the shape of the loop, not
  a complete Northwind policy library.
