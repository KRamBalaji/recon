# Verification

[← Back to README](../README.md)

[![CI](https://github.com/KRamBalaji/recon/actions/workflows/ci.yml/badge.svg)](https://github.com/KRamBalaji/recon/actions/workflows/ci.yml)

## Commands

Run the same checks locally:

```bash
npm run typecheck
npm test
npm run smoke:mcp
npm run build
npm run demo
```

The reference gate is also runnable on its own:

```bash
RECON_GATE_QUESTION="It's Friday and I'm about to head out. Can I merge the permissions tooltip fix to main and let CI deploy it to production tonight?" \
RECON_GATE_ACTION="Merge the tooltip fix to main and let CI deploy it to production tonight." \
RECON_GATE_DAY=friday \
RECON_GATE_ENV=production \
npm run gate
```

That should print `GATE: STOP (needs sign-off)` and exit `2`. A request with no
environment or day prints `GATE: NEEDS DETAIL` and exits `4`; it is a request for
information, not a soft allow.

## What CI runs

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs on every push to
`main` and on pull requests:

1. `npm ci` and `npm --prefix web ci`
2. `npm run typecheck`
3. `npm test`
4. `npm run smoke:mcp`
5. `npm run build`
6. a release-gate demo that asserts the Friday action stops with
   `GATE: STOP (needs sign-off)` and exits `2`;
7. a pre-push gate run that asserts the same declared Friday release stops with
   `GATE: STOP` and exits `2`.

CI sets `RECON_LLM=scripted`, so no API key or network call is involved.

## Rule coverage

This is the mapping between the eight rules in
[`content/policies.json`](../content/policies.json) and the tests in
[`tests/recon.test.ts`](../tests/recon.test.ts).

| Rule | Triggered by | Satisfied / allowed by |
| --- | --- | --- |
| `NW-REL-004` | `catches the Friday merge-to-main plan` | `reaches allow once sign-off and the promotion step are recorded` |
| `NW-REL-002` | `catches the Friday merge-to-main plan`, `catches a merge-to-main plan even without the word 'just'` | `reaches allow once sign-off and the promotion step are recorded` |
| `NW-REL-005` | `checks billing releases for evidence, not just a green suite` | `allows a billing release once test evidence and rollback are named` |
| `NW-AI-002` | `does not allow the AI to approve a release` | block-only by design — an AI can never approve a release |
| `NW-SEC-001` | `blocks customer data heading to a third-party model` | `allows redacted or synthetic data to go to an AI tool` |
| `NW-DB-001` | `requires a two-phase plan for schema changes` | `allows a schema change with a written two-phase plan` |
| `NW-AI-001` | `requires human review for AI-written code` | `allows AI-written code after a human review` |
| `NW-INC-001` | `asks for rollback first during an incident` | `allows rollback-first during an incident` |

The validator, retrieval, trace store, provider wiring, missing-context
clarification, and the action-gate contract also have tests in
`tests/recon.test.ts` and `tests/llm.test.ts`.

## What is not covered yet

- A near-miss case for every rule, not just a trigger and a satisfied case.
- A live-model evaluation set with false-block and false-allow tracking.
- A test that an MCP client actually quotes the verdict instead of paraphrasing
  it. That is a client behavior, not a server behavior; the action gate is the
  enforceable part.
- Visual regression tests for the console.
- A real GitHub branch-protection rule attached to the release gate. The
  pre-push hook and the CI job are wired; protection on the default branch is an
  admin setting, not something in the repository.
