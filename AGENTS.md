# Recon repository instructions

Recon is a guardrail, not a general assistant. Before you propose, approve, or
carry out a release, deploy, promotion, rollback, migration, customer-data, or
AI-approval action in this repository, run the check and follow the verdict.

Use the MCP tool `recon_check` when it is available. Otherwise run:

```bash
npm run gate -- --question "..." --action "..."
```

Or set `RECON_GATE_QUESTION`, `RECON_GATE_ACTION`, `RECON_GATE_DAY`, and
`RECON_GATE_ENV` and run `npm run gate`.

## How to treat the verdict

| Verdict | What to do |
| --- | --- |
| `allow` | Proceed. Keep the `traceId` with the change. |
| `coach` | Answer the rule's coaching questions and include the safe path before proceeding. |
| `require_approval` | Stop. Do not merge, deploy, or promote. Show the required approval and the safe path. |
| `block` | Refuse the action. Explain the rule and the safe alternative. |

- Never rewrite a `require_approval` or `block` into permission.
- Keep the rule IDs and `traceId` in the answer.
- The console and API render the authoritative result. An MCP client still writes
  the final prose, so quote the `VERDICT:` line and do not soften it.
- Use `recon_search` for handbook questions, and `recon_record_outcome` after the
  person decides what to do.

See [docs/enforcement.md](docs/enforcement.md) for the guarantee boundary and the
action-layer gate.
