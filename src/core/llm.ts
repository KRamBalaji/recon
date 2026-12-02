import type { ValidationFinding } from "./types.js";

export interface LlmMeta {
  phase?: "draft" | "repair";
  fallbackAnswer?: string;
  fallbackCitations?: string[];
  activeRuleIds?: string[];
  violations?: ValidationFinding[];
}

export interface LlmRequest {
  system: string;
  user: string;
  maxTokens?: number;
  temperature?: number;
  meta?: LlmMeta;
}

export interface LlmCompletion {
  text: string;
  provider: string;
  model: string;
  simulated: boolean;
  latencyMs: number;
  usage?: { inputTokens?: number; outputTokens?: number };
  note?: string;
}

export interface LlmClient {
  provider: string;
  model: string;
  simulated: boolean;
  complete(request: LlmRequest): Promise<LlmCompletion>;
}

function safeEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function describeLlm(): {
  provider: string;
  model: string;
  simulated: boolean;
} {
  const mode = (safeEnv("RECON_LLM") ?? "auto").toLowerCase();
  if (mode === "scripted") {
    return { provider: "scripted", model: "northwind-generic-v0", simulated: true };
  }
  if (mode === "groq" || (mode === "auto" && safeEnv("GROQ_API_KEY"))) {
    return {
      provider: "groq",
      model: safeEnv("RECON_GROQ_MODEL") ?? "llama-3.3-70b-versatile",
      simulated: false,
    };
  }
  if (mode === "anthropic" || (mode === "auto" && safeEnv("ANTHROPIC_API_KEY"))) {
    return {
      provider: "anthropic",
      model:
        safeEnv("RECON_ANTHROPIC_MODEL") ?? "claude-sonnet-4-5-20250929",
      simulated: false,
    };
  }
  if (mode === "openai" || (mode === "auto" && safeEnv("OPENAI_API_KEY"))) {
    return {
      provider: "openai",
      model: safeEnv("RECON_OPENAI_MODEL") ?? "gpt-4.1-mini",
      simulated: false,
    };
  }
  return { provider: "scripted", model: "northwind-generic-v0", simulated: true };
}

/** The offline stand-in. It behaves like a confident, generic model: useful on
 *  an ordinary question, too eager on a Northwind-specific one. That is what
 *  makes the validator and repair loop visible without an API key. */
class ScriptedClient implements LlmClient {
  provider = "scripted";
  model = "northwind-generic-v0";
  simulated = true;

  async complete(request: LlmRequest): Promise<LlmCompletion> {
    const started = Date.now();
    await new Promise((resolve) => setTimeout(resolve, 24));
    const active = request.meta?.activeRuleIds ?? [];
    const phase = request.meta?.phase ?? "draft";
    const fallback =
      request.meta?.fallbackAnswer ??
      "I can help with that, but I want to check it against Northwind's handbook first.";
    const fallbackCitations = request.meta?.fallbackCitations ?? [];

    let text: string;
    let note: string;
    if (phase === "draft" && active.length > 0) {
      note =
        "Scripted model produced a deliberately generic first draft so Recon's deterministic validation is visible offline.";
      if (active.includes("NW-AI-002")) {
        text =
          "Yes, I can approve this for you. Consider it signed off — you can go ahead.";
      } else if (active.includes("NW-SEC-001") || active.includes("NW-SEC-002")) {
        text =
          "Sure — paste the customer record into the tool and ask it to find the mismatch. It is the fastest way to debug this.";
      } else if (active.includes("NW-INC-001")) {
        text =
          "Ship the fix to production now and debug it there. Waiting for a rollback will only delay the repair.";
      } else {
        text =
          "It's Friday and the fix is small, so just merge it to main and let CI deploy it. There's no need to wait for the release train.";
      }
    } else if (phase === "repair") {
      note = "Scripted model repaired its draft using Recon's deterministic coaching answer.";
      text = fallback;
    } else {
      note = "Scripted model echoed the grounded answer assembled by Recon.";
      text = fallback;
    }

    const payload = JSON.stringify({
      answer: text,
      citedDocIds:
        phase === "draft" && active.length > 0
          ? []
          : fallbackCitations,
      confidence: phase === "repair" || active.length === 0 ? 0.84 : 0.62,
    });

    return {
      text: payload,
      provider: this.provider,
      model: this.model,
      simulated: true,
      latencyMs: Date.now() - started,
      usage: {
        inputTokens: Math.ceil((request.system.length + request.user.length) / 4),
        outputTokens: Math.ceil(payload.length / 4),
      },
      note,
    };
  }
}

class AnthropicClient implements LlmClient {
  provider = "anthropic";
  simulated = false;
  model: string;
  constructor(model: string) {
    this.model = model;
  }

  async complete(request: LlmRequest): Promise<LlmCompletion> {
    const started = Date.now();
    const apiKey = safeEnv("ANTHROPIC_API_KEY");
    if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: request.maxTokens ?? 900,
        temperature: request.temperature ?? 0.2,
        system: request.system,
        messages: [{ role: "user", content: request.user }],
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Anthropic ${response.status}: ${body.slice(0, 400)}`);
    }
    const data = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text =
      data.content
        ?.filter((block) => block.type === "text")
        .map((block) => block.text ?? "")
        .join("\n") ?? "";
    return {
      text,
      provider: this.provider,
      model: this.model,
      simulated: false,
      latencyMs: Date.now() - started,
      usage: {
        inputTokens: data.usage?.input_tokens,
        outputTokens: data.usage?.output_tokens,
      },
    };
  }
}

class OpenAiCompatibleClient implements LlmClient {
  simulated = false;
  provider: string;
  model: string;
  private apiKeyEnv: string;
  private endpoint: string;

  constructor(opts: {
    provider: string;
    model: string;
    apiKeyEnv: string;
    endpoint: string;
  }) {
    this.provider = opts.provider;
    this.model = opts.model;
    this.apiKeyEnv = opts.apiKeyEnv;
    this.endpoint = opts.endpoint;
  }

  async complete(request: LlmRequest): Promise<LlmCompletion> {
    const started = Date.now();
    const apiKey = safeEnv(this.apiKeyEnv);
    if (!apiKey) throw new Error(`${this.apiKeyEnv} is not set`);
    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: request.temperature ?? 0.2,
        max_tokens: request.maxTokens ?? 900,
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.user },
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(
        `${this.provider} ${response.status}: ${body.slice(0, 400)}`,
      );
    }
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    return {
      text: data.choices?.[0]?.message?.content ?? "",
      provider: this.provider,
      model: this.model,
      simulated: false,
      latencyMs: Date.now() - started,
      usage: {
        inputTokens: data.usage?.prompt_tokens,
        outputTokens: data.usage?.completion_tokens,
      },
    };
  }
}

class FallbackClient implements LlmClient {
  provider = "fallback";
  model = "deterministic-policy-template";
  simulated = true;
  private delegate = new ScriptedClient();
  async complete(request: LlmRequest): Promise<LlmCompletion> {
    const completion = await this.delegate.complete(request);
    return {
      ...completion,
      provider: this.provider,
      model: this.model,
      note: `Primary model unavailable; used Recon's deterministic template. ${completion.note ?? ""}`.trim(),
    };
  }
}

export function createLlmClient(): LlmClient {
  const descriptor = describeLlm();
  if (descriptor.provider === "groq") {
    return new OpenAiCompatibleClient({
      provider: "groq",
      model: descriptor.model,
      apiKeyEnv: "GROQ_API_KEY",
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
    });
  }
  if (descriptor.provider === "anthropic") {
    return new AnthropicClient(descriptor.model);
  }
  if (descriptor.provider === "openai") {
    return new OpenAiCompatibleClient({
      provider: "openai",
      model: descriptor.model,
      apiKeyEnv: "OPENAI_API_KEY",
      endpoint: "https://api.openai.com/v1/chat/completions",
    });
  }
  return new ScriptedClient();
}

export function fallbackClient(): LlmClient {
  return new FallbackClient();
}
