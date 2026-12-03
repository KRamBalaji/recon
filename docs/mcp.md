# MCP server

[← Back to README](../README.md)

The server speaks MCP over stdio and is implemented in
[`src/mcp/server.ts`](../src/mcp/server.ts).

## Tools

| Tool | Purpose |
| --- | --- |
| `recon_check` | Run a question/action through the full loop. Returns verdict, findings, coaching, citations, trace, and validator details. |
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

The tool result includes the authoritative verdict and a `traceId`; the client
should not soften a `require_approval` or `block` result.

![Claude Desktop calling recon_check and receiving NEEDS SIGN-OFF](images/recon-mcp.png)

Claude Desktop calling `recon_check`: the answer uses the same two rule IDs and
safe path as the console.

## Smoke test

Verify the transport end to end:

```bash
npm run smoke:mcp
```

This launches the real stdio server, lists tools and resources, calls all four
tools, reads a handbook resource, and asserts the Friday verdict is
`require_approval`.
