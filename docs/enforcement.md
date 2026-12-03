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

- `recon_check` returns a stable `verdict` (`allow`, `coach`, `require_approval`,
  `block`), a `verdictLabel`, the triggered rule IDs, and a `traceId`.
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
with the deterministic client, prints the verdict and trace, and exits non-zero
for anything that is not safe to proceed:

```bash
RECON_GATE_QUESTION="It's Friday and I'm about to head out. Can I merge the permissions tooltip fix to main and let CI deploy it to production tonight?" \
RECON_GATE_ACTION="Merge the tooltip fix to main and let CI deploy it to production tonight." \
RECON_GATE_DAY=friday \
RECON_GATE_ENV=production \
npm run gate
# VERDICT: NEEDS SIGN-OFF (require_approval)
# GATE: BLOCK
# exit 2
```

Exit codes: `0` allow, `1` coach (needs a human answer), `2` require_approval,
`3` block. The gate is intentionally small; the point is the contract.

## What this still does not solve

- A client can call the tool and ignore the answer. Only the action gate closes
  that loop.
- The gate needs identity and a real approval source. A boolean in the request is
  a demo shortcut; production should read `/oncall approve` from the on-call
  system.
- The policy facts are still inferred from text. Ambiguous requests should be
  clarified, not guessed. The `context` override is the escape hatch.
- A gate can be bypassed by someone with merge rights. Treat it as a speed bump
  with an audit trail, not a jail.

See [Guardrails](guardrails.md), [MCP](mcp.md), and [Design notes](design-notes.md)
for the rest of the loop.
