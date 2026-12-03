# MCP server

[← Back to README](../README.md)

The server speaks MCP over stdio and is implemented in
[`src/mcp/server.ts`](../src/mcp/server.ts).

## Tools

| Tool | Purpose |
| --- | --- |
| `recon_check` | Run a question/action through the full loop. Returns verdict (`allow`, `clarify`, `coach`, `require_approval`, `block`), findings with decision/goal references, coaching, citations, trace, and validator details. |
| `recon_search` | Search the Northwind handbook and return evidence with owners and freshness. |
| `recon_record_outcome` | Attach what happened next to a trace. |
| `recon_health` | Show the active model, handbook size, policy version, and trace count. |

## Resources

- `northwind://handbook/<doc-id>` for each of the seven pages.
- `northwind://policies` for the machine-readable policy pack.

## Client configuration

A project-level [`.mcp.json`](../.mcp.json) is included for Claude Code. Open the
repo as the project and approve the `recon` server when prompted. The MCP server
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

With [`AGENTS.md`](../AGENTS.md) or [`.cursor/rules/recon.mdc`](../.cursor/rules/recon.mdc)
in place, the client should pick the tool up from the repo instructions, so the
person does not have to say "use recon_check" in every prompt. The example says it
explicitly so it works in any client.

The tool result includes the authoritative verdict and a `traceId`; the client
must not soften a `require_approval` or `block` result. A `clarify` result means the
environment or day was missing, and the client should ask rather than fill the gap
with a guess. That is a contract, not a technical control: the client still writes
the final prose. See **[Enforcement and limits](enforcement.md)** for the three
layers and the action-layer gate.

![Claude Desktop calling recon_check and receiving NEEDS SIGN-OFF](images/recon-mcp.png)

Claude Desktop calling `recon_check`: the tool returns the same two rule IDs and
safe path as the console. The client writes the surrounding prose.

## Smoke test

Verify the transport end to end:

```bash
npm run smoke:mcp
```

This launches the real stdio server, lists tools and resources, calls all four
tools, reads a handbook resource, and asserts the Friday verdict is
`require_approval`.
