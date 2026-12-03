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
