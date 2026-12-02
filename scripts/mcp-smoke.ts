import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const cwd = process.cwd();
const transport = new StdioClientTransport({
  command: path.join(cwd, "node_modules/.bin/tsx"),
  args: [path.join(cwd, "src/mcp/server.ts")],
  cwd,
  stderr: "inherit",
  env: {
    ...process.env as Record<string, string>,
    RECON_LLM: process.env.RECON_LLM ?? "scripted",
    RECON_TRACE_FILE: ".recon/mcp-smoke-traces.jsonl",
  },
});

const client = new Client({ name: "recon-smoke", version: "0.1.0" });

try {
  await client.connect(transport);

  const tools = await client.listTools();
  console.log(
    `MCP tools (${tools.tools.length}): ${tools.tools.map((tool) => tool.name).join(", ")}`,
  );

  const resources = await client.listResources();
  console.log(
    `MCP resources (${resources.resources.length}): ${resources.resources
      .slice(0, 3)
      .map((resource) => resource.uri)
      .join(", ")}${resources.resources.length > 3 ? ", …" : ""}`,
  );

  const health = await client.callTool({
    name: "recon_health",
    arguments: {},
  });
  const healthText =
    Array.isArray(health.content) && health.content[0]?.type === "text"
      ? health.content[0].text
      : "";
  if (!healthText.includes("Rules:") || !healthText.includes("Knowledge:")) {
    throw new Error("recon_health did not return knowledge and rules");
  }
  console.log("\n--- recon_health ---");
  console.log(healthText);

  const search = await client.callTool({
    name: "recon_search",
    arguments: { query: "Friday release on-call sign-off", limit: 3 },
  });
  const searchStructured = search.structuredContent as
    | { hits?: Array<{ chunk?: { docId?: string } }> }
    | undefined;
  if (!searchStructured?.hits?.length) {
    throw new Error("recon_search returned no hits");
  }
  if (searchStructured.hits[0]?.chunk?.docId !== "release-process") {
    throw new Error("recon_search did not rank release-process first");
  }
  console.log("\n--- recon_search ---");
  console.log(
    Array.isArray(search.content) && search.content[0]?.type === "text"
      ? search.content[0].text
      : "Search returned hits.",
  );

  const firstResource = resources.resources[0];
  if (!firstResource) throw new Error("MCP server exposed no resources");
  const resource = await client.readResource({ uri: firstResource.uri });
  const firstContent = resource.contents[0];
  const resourceText =
    firstContent && "text" in firstContent ? firstContent.text : undefined;
  if (typeof resourceText !== "string" || !resourceText.startsWith("# ")) {
    throw new Error("MCP handbook resource did not return markdown");
  }
  console.log(
    `\n--- ${firstResource.uri} ---\n${resourceText.split("\n").slice(0, 4).join("\n")}`,
  );

  const result = await client.callTool({
    name: "recon_check",
    arguments: {
      question:
        "It's Friday and I'm about to head out. Can I just merge the permissions tooltip fix to main and let CI deploy it?",
      proposedAction:
        "Merge the tooltip fix to main and let CI deploy it to production tonight.",
      user: {
        name: "Maya Chen",
        role: "Product engineer",
        tenureDays: 11,
      },
      context: {
        dayOfWeek: "friday",
        environment: "production",
      },
    },
  });

  const content = Array.isArray(result.content) ? result.content : [];
  const text = content
    .filter(
      (block): block is { type: "text"; text: string } =>
        Boolean(block) && (block as { type?: string }).type === "text",
    )
    .map((block) => block.text)
    .join("\n");

  console.log("\n--- recon_check ---");
  console.log(text.slice(0, 1800));

  const structured = result.structuredContent as
    | { traceId?: string; verdict?: string }
    | undefined;
  if (!structured?.traceId) throw new Error("recon_check returned no traceId");
  if (structured.verdict !== "require_approval") {
    throw new Error(`Expected require_approval, got ${structured.verdict}`);
  }

  const outcome = await client.callTool({
    name: "recon_record_outcome",
    arguments: {
      traceId: structured.traceId,
      kind: "signoff_received",
      note: "Smoke test: on-call sign-off recorded.",
      actor: "Nora Patel",
    },
  });
  console.log("\n--- recon_record_outcome ---");
  console.log(
    Array.isArray(outcome.content) && outcome.content[0]?.type === "text"
      ? outcome.content[0].text
      : "Outcome recorded.",
  );

  console.log("\nMCP smoke test passed.");
} finally {
  await client.close();
}
