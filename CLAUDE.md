# Claude Code instructions

Read and follow [AGENTS.md](AGENTS.md).

In short: call `recon_check` before any release, deploy, promotion, rollback,
migration, customer-data, or AI-approval action. Follow the verdict, keep the rule
IDs and `traceId`, and never soften a `require_approval` or `block` result.
