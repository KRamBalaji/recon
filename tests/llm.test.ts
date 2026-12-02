import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { createLlmClient, describeLlm } from "../src/core/llm.js";

const keys = ["RECON_LLM", "GROQ_API_KEY", "RECON_GROQ_MODEL"] as const;
const original = Object.fromEntries(
  keys.map((key) => [key, process.env[key]]),
) as Record<(typeof keys)[number], string | undefined>;

after(() => {
  for (const key of keys) {
    const value = original[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("Groq provider wiring", () => {
  it("selects Groq before Anthropic and OpenAI in auto mode", () => {
    process.env.RECON_LLM = "auto";
    process.env.GROQ_API_KEY = "gsk_test_key";
    process.env.RECON_GROQ_MODEL = "openai/gpt-oss-20b";
    process.env.ANTHROPIC_API_KEY = "";
    process.env.OPENAI_API_KEY = "";

    assert.deepEqual(describeLlm(), {
      provider: "groq",
      model: "openai/gpt-oss-20b",
      simulated: false,
    });

    const client = createLlmClient();
    assert.equal(client.provider, "groq");
    assert.equal(client.model, "openai/gpt-oss-20b");
    assert.equal(client.simulated, false);
  });

  it("uses a sensible Groq default model when none is configured", () => {
    process.env.RECON_LLM = "groq";
    process.env.GROQ_API_KEY = "gsk_test_key";
    delete process.env.RECON_GROQ_MODEL;

    assert.deepEqual(describeLlm(), {
      provider: "groq",
      model: "llama-3.3-70b-versatile",
      simulated: false,
    });
  });

  it("still supports the offline scripted mode", () => {
    process.env.RECON_LLM = "scripted";

    assert.deepEqual(describeLlm(), {
      provider: "scripted",
      model: "northwind-generic-v0",
      simulated: true,
    });
    assert.equal(createLlmClient().simulated, true);
  });
});
