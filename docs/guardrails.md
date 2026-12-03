# The deep layer: Guardrails

[← Back to README](../README.md)

## Why this approach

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

## The loop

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

## Deterministic rules

The pack lives in [`content/policies.json`](../content/policies.json). It is
currently version `2026-11-25` and has eight rules:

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
`allow < clarify < coach < require_approval < block`. There is no model call in that
calculation.

### Missing context is a verdict of its own

Release rules need two facts before they can be applied: the environment and, for
production changes, the day of week. Recon derives them from the text and from
`context`, and when a release action still leaves one of them unknown it returns
`clarify` rather than guessing. The decision is not hidden: the result carries a
`clarification` with the missing fields and the questions Recon asks.

The clarify verdict never overrides a triggered finding. If a coach-level rule
already fired, the higher verdict wins, but the missing-context questions are still
attached to the coaching block.

### Decisions behind the rules

The rules are not arbitrary process trivia. Each one traces back to a written
Northwind decision in
[`content/northwind/product-goals.md`](../content/northwind/product-goals.md),
which is one of the seven handbook pages loaded by the retriever:

| Decision | Rule | Goal | What it settles |
| --- | --- | --- | --- |
| D-014 | `NW-REL-004` | Calm releases | Release safety is not traded for speed; Friday releases need on-call sign-off. |
| D-019 | `NW-REL-005` | Billing correctness | Billing changes get an extra verification step and a rollback note. |
| D-023 | validator, citations | Useful AI | AI assistants must cite Northwind's own pages instead of inventing policy. |
| D-027 | `NW-DB-001`, `NW-INC-001` | Calm releases | Prefer reversible changes; two-phase migrations add the new shape before removing the old, and incidents roll back first. |

The rule's evidence points at the process page that states the mechanics; the
decision log explains why the rule exists. Both are retrievable, so the answer can
cite either.

Every finding carries the decision ID and the goal it serves (`decision` and
`goal` on the rule, propagated into the finding), and the runtime output — answers,
the gate, and the MCP text result — includes them. The docs table is a summary; the
policy payload is the source the code reads.

Facts are inferred from the request and can be explicitly overridden in `context`.
That matters for integrations: an approval system can say
`hasOnCallSignoff: true` after a real approval exists, rather than hoping the
model guesses correctly from prose.

## Retrieval

[`src/core/knowledge.ts`](../src/core/knowledge.ts) loads seven hand-written
Northwind pages — including `product-goals.md`, which carries the Q4 goals and the
decision log — parses their frontmatter, splits them into sections, and ranks
sections with a small explainable lexical retriever. It shows the score and the
matching passage to the user.

There is no vector database. For a handbook this size, a retriever that can be
inspected is more useful than a similarity score that cannot be explained. The
evidence object keeps the document id, owner, section, quote, and updated date,
so every process claim can be checked.

## The validator and repair pass

The model is asked for strict JSON:

```json
{
  "answer": "...",
  "citedDocIds": ["release-process"],
  "confidence": 0.88
}
```

The post-generation validator in [`src/core/validator.ts`](../src/core/validator.ts)
then checks the answer against the deterministic findings:

- required document citations are present;
- each triggered rule's required terms are mentioned;
- each rule's forbidden assertions are absent;
- a triggered result does not contain generic de-escalation language such as
  "you're clear", "safe to ship", or "just go ahead";
- the answer does not replace the supplied context with the real-world date
  (for example, saying "today is Thursday" in a Friday request);
- malformed or empty output is rejected.

If validation fails, the model gets one repair attempt with the exact violations.
If that also fails, Recon falls back to a hand-built safe answer. The person still
gets the correct finding, the quote, the questions, and the safe path. The model
never gets the last word just because it is fluent.

## Audit trail

Every check is appended to `.recon/traces.jsonl` as a JSON line. Later outcomes
(`signoff_received`, `escalated`, `proceeded_anyway`, `abandoned`) are appended
separately. The index is rebuilt on boot.

This is intentionally boring storage: a person can inspect it with `jq`, it
survives a restart, and a follow-up can point at its parent trace. It is not a
compliance system, but it is enough to see whether the guardrail changed what
someone did.
