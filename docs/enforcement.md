# Enforcement and limits

[← Back to README](../README.md)

Recon makes a strong claim: the model can explain a decision, but it cannot
overrule it. That claim is true only where Recon controls the rendering. This page
states the boundary and shows how to move the check from "the assistant should
call it" to "the action cannot proceed without it".

## Where the guarantee holds

The console, the API, and the CLI all call `runCheck()`. The verdict is computed
by [`src/core/policy.ts`](../src/core/policy.ts) before the model is called, and
the answer is validated after generation. If the model drifts or fails, the
deterministic template is the fallback. In those surfaces, the verdict on screen
is the verdict the policy engine produced.

## Where it does not

MCP is a tool call, not a renderer. `recon_check` returns the verdict, findings,
citations, coaching, and a `traceId`, but the host assistant writes the final
message the person reads. Nothing in the protocol prevents a client from
paraphrasing a `require_approval` result into "go ahead". The server instruction
and tool description say "do not soften", but that is a contract, not a control.

The same is true of a fixed response. Returning a `mustShow` string makes the
intended text unambiguous, but a client can still ignore it. Do not confuse a
strong prompt with an enforcement mechanism.

## Three layers

### 1. Make the tool likely to be chosen

- Repo instructions: [`AGENTS.md`](../AGENTS.md), [`CLAUDE.md`](../CLAUDE.md), and
  [`.cursor/rules/recon.mdc`](../.cursor/rules/recon.mdc) tell coding assistants
  to check before release, deploy, promotion, rollback, migration, customer-data,
  or AI-approval actions.
- The tool description in [`src/mcp/server.ts`](../src/mcp/server.ts) names those
  triggers and says the verdict is authoritative.
- The demo prompt is explicit on purpose. In a real client, the repo rule should do
  that work, so the person does not have to remember.

This layer improves selection. It does not guarantee it.

### 2. Make the result hard to misread

- `recon_check` returns a stable `verdict` (`allow`, `clarify`, `coach`,
  `require_approval`, `block`), a `verdictLabel`, the triggered rule IDs, and a
  `traceId`. `clarify` means the environment or day is missing; it is a question,
  not a soft allow.
- The text result starts with `VERDICT:` so a client can quote it verbatim.
- `structuredContent` carries the full `ReconResult` for clients that parse it.
- The validator rejects drafts that contradict the request, so the explanation
  cannot invent a different day or a missing approval.

This layer reduces accidental softening. It still relies on the client.

### 3. Gate the action

This is the only binding layer. Put the check where the action happens, not where
the prose happens:

- a pre-push hook or CI job that reads the proposed release action and refuses to
  continue unless the verdict is `allow` or a valid approval is attached;
- a PR label or workflow that runs `npm run gate` and blocks merge on
  `require_approval` or `block`;
- a deploy-console integration that checks the `traceId` before promotion.

The repo includes a reference gate:
[`scripts/release-gate.ts`](../scripts/release-gate.ts). It runs the same harness
with the deterministic client, prints the verdict, the decision-log reference,
and the trace, and exits non-zero for anything that is not safe to proceed:

```bash
RECON_GATE_QUESTION="It's Friday and I'm about to head out. Can I merge the permissions tooltip fix to main and let CI deploy it to production tonight?" \
RECON_GATE_ACTION="Merge the tooltip fix to main and let CI deploy it to production tonight." \
RECON_GATE_DAY=friday \
RECON_GATE_ENV=production \
npm run gate
# VERDICT: NEEDS SIGN-OFF (require_approval)
# RULES
# - NW-REL-004: Friday production releases need on-call sign-off [D-014 · Calm releases]
# GATE: STOP (needs sign-off)
# exit 2
```

The status line is part of the contract. `GATE: BLOCK` is reserved for a policy
block. A missing sign-off is a stop, not a block, and a missing fact is a request
for detail:

| Verdict | Gate line | Exit |
| --- | --- | --- |
| `allow` | `GATE: PASS` | `0` |
| `coach` | `GATE: PAUSE (answer the coaching questions)` | `1` |
| `require_approval` | `GATE: STOP (needs sign-off)` | `2` |
| `block` | `GATE: BLOCK` | `3` |
| `clarify` | `GATE: NEEDS DETAIL (missing …)` | `4` |

The same rules are used by the console, the API, the MCP server, and the gate.
The decision ID and goal travel with each finding, so the runtime output points
back to the written decision instead of hiding it in a docs table.

### Pre-push gate

[`.githooks/pre-push`](../.githooks/pre-push) runs the same gate on the commits
Git is about to send. Install it once:

```bash
npm run hooks:install   # git config core.hooksPath .githooks
```

A release declares itself in the commit message. The hook does not guess from a
filename or a generic commit subject:

```text
Ship the invoice rounding fix

Recon-Release: Deploy the invoice rounding fix to production
Recon-Question: Can I deploy the invoice rounding fix to production?
Recon-Day: thursday
Recon-Env: production
```

If the verdict is not `allow`, the push is refused. A version tag
(`refs/tags/v1.2.0` or `refs/tags/release-*`) must carry a declaration in the
tagged commit; a tag without one is refused with `GATE: NEEDS DETAIL`. Pushes with
no release declaration are left alone, so ordinary work is not blocked.

The `Recon-Release:` trailer is added by whoever prepares the release commit — the
on-call engineer or the assistant acting for them — whenever the commit ships a
production release, deploy, promotion, or rollback.

The hook is a speed bump, not a jail: `git push --no-verify` bypasses any Git
hook. The CI check in
[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) exercises the same
script with a declared Friday release, so the contract is tested even when a
developer has not installed the hook.

## What this still does not solve

- A client can call the tool and ignore the answer. Only the action gate closes
  that loop.
- The gate needs identity and a real approval source. A boolean in the request is
  a demo shortcut; production should read `/oncall approve` from the on-call
  system.
- The policy facts are still inferred from text. Recon now asks when the
  environment or day is missing, but other facts still come from phrasing or the
  `context` override. Ambiguous approval evidence should be sent as context, not
  guessed from prose.
- A gate can be bypassed by someone with merge rights. Treat it as a speed bump
  with an audit trail, not a jail.

See [Guardrails](guardrails.md), [MCP](mcp.md), and [Design notes](design-notes.md)
for the rest of the loop.
