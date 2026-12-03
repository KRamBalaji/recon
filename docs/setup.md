# Setup and running Recon

[← Back to README](../README.md)

Requires Node 20.19+ and npm.

## Local development

```bash
npm run setup      # installs the server and web dependencies
cp .env.example .env

npm run dev
```

- UI: <http://localhost:5173>
- API: <http://localhost:4317>

The console runs the Friday demo on first load. Everything works offline because
the `scripted` model is a deliberately generic stand-in: it gives the eager answer,
then the deterministic validator catches it.

## Single production-style process

```bash
npm run build
npm start
# UI and API both on http://localhost:4317
```

`npm run build` typechecks the server and builds the React console into `web/dist`.
`npm start` serves both from one Express process.

## Docker (optional)

If you would rather not install Node locally:

```bash
docker build -t recon .
docker run --rm -p 4317:4317 --env-file .env recon
# UI and API both on http://localhost:4317
```

`--env-file .env` passes `GROQ_API_KEY` at runtime; keys are not copied into the
image. Without a key, the image falls back to the scripted model. The container
runs as the unprivileged `node` user and keeps the local audit log in `.recon/`.

The MCP server is stdio-only and is meant to run on your machine, not in the
container.

## Using a real model

Recon uses **Groq** when a key is present because it has a free, rate-limited
tier. Create a key at <https://console.groq.com/keys>, then set this in `.env`:

```bash
RECON_LLM=groq
GROQ_API_KEY=gsk_your_key_here
RECON_GROQ_MODEL=openai/gpt-oss-20b
```

Groq exposes an OpenAI-compatible chat-completions API, so Recon calls
`https://api.groq.com/openai/v1/chat/completions` with a bearer token. The model
is configurable; `openai/gpt-oss-20b` is the default. For stronger reasoning, use
`openai/gpt-oss-120b`; `qwen/qwen3.8-27b` and the Llama models are also available
on some accounts. Check Groq's current model and rate-limit pages before a demo
because the catalog and per-account access change.

Anthropic and OpenAI remain available as optional fallbacks:

```bash
# Optional
ANTHROPIC_API_KEY=sk-ant-...
RECON_ANTHROPIC_MODEL=claude-sonnet-4-5-20250929

# Optional
OPENAI_API_KEY=sk-...
RECON_OPENAI_MODEL=gpt-4.1-mini
```

`RECON_LLM=auto` (the default) picks Groq first, then Anthropic, then OpenAI,
then the offline scripted fallback. You can force one with
`RECON_LLM=groq|anthropic|openai|scripted`.

The validator and repair loop run in every mode. A live model does not get a
weaker guardrail.

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `RECON_LLM` | `auto` | `auto`, `groq`, `anthropic`, `openai`, or `scripted` |
| `GROQ_API_KEY` | — | Groq key; selected first in `auto` mode |
| `RECON_GROQ_MODEL` | `openai/gpt-oss-20b` | Groq model id |
| `ANTHROPIC_API_KEY` | — | Optional Anthropic fallback |
| `RECON_ANTHROPIC_MODEL` | `claude-sonnet-4-5-20250929` | Anthropic model id |
| `OPENAI_API_KEY` | — | Optional OpenAI fallback |
| `RECON_OPENAI_MODEL` | `gpt-4.1-mini` | OpenAI model id |
| `PORT` | `4317` | API and UI port |
| `RECON_TRACE_FILE` | `.recon/traces.jsonl` | Audit log path |

## CLI demo

```bash
npm run demo
npm run demo -- "Can I paste a customer record into ChatGPT?"
npm run demo -- --json
```

The first command runs the Friday scenario and then the signed-off follow-up.

## Verification

```bash
npm run typecheck   # server + web
npm test            # guardrail, retrieval, validator, trace store
npm run smoke:mcp   # real stdio MCP client/server round trip
npm run build       # server types + web production build
npm run demo        # Friday conflict and the signed-off follow-up
npm run gate        # reference release gate (needs RECON_GATE_* or flags)
npm run gate:push   # same gate, fed by Git-style push refs on stdin
npm run hooks:install # point git at .githooks
```

CI runs the same commands on every push and pull request, plus the release gate
stop case and the pre-push gate. The rule-to-test matrix is in
**[Verification](verification.md)**.

The demo and tests run without API keys. The scripted model exists so the
guardrail loop is visible offline; a configured Groq key swaps in a real,
rate-limited model without changing the policy, validator, or audit behavior.

## Groq free-tier notes

The free tier is rate-limited, and the exact numbers change. Two practical rules:

- Wait about 15–20 seconds between live checks; each check includes handbook
  evidence and policy findings.
- If a check falls back to `fallback/deterministic-policy-template`, the token
  limit was hit. The verdict is still correct. Wait a few seconds and retry.

For a fast, repeatable recording without rate limits, run:

```bash
RECON_LLM=scripted npm run dev
```

If Groq returns `model_not_found`, the configured model is not available on that
account. Pick one from <https://console.groq.com/docs/models> and set
`RECON_GROQ_MODEL` accordingly.
