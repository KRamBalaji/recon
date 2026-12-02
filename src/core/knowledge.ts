import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type {
  Evidence,
  KnowledgeChunk,
  KnowledgeDoc,
  PolicyRule,
  SearchHit,
} from "./types.js";

const CONTENT_DIR = fileURLToPath(
  new URL("../../content/northwind", import.meta.url),
);

const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "but",
  "by",
  "can",
  "could",
  "do",
  "does",
  "for",
  "from",
  "get",
  "has",
  "have",
  "how",
  "i",
  "if",
  "in",
  "is",
  "it",
  "its",
  "just",
  "me",
  "my",
  "of",
  "on",
  "or",
  "our",
  "should",
  "so",
  "that",
  "the",
  "their",
  "then",
  "there",
  "this",
  "to",
  "we",
  "what",
  "when",
  "where",
  "which",
  "who",
  "why",
  "will",
  "with",
  "would",
  "you",
  "your",
]);

/** Light stemming so "deploys" and "deploy" land on the same passage. */
function stem(token: string): string {
  if (token.length <= 4) return token;
  if (token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.endsWith("ing") && token.length > 5) return token.slice(0, -3);
  if (token.endsWith("ed") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("es") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9+_-]*/g) ?? [])
    .filter((token) => token.length > 1 && !STOPWORDS.has(token))
    .map(stem);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseArray(value: string): string[] {
  const trimmed = value.trim();
  if (!trimmed.startsWith("[")) return trimmed ? [trimmed.replace(/^['"]|['"]$/g, "")] : [];
  return trimmed
    .slice(1, -1)
    .split(",")
    .map((item) => item.trim().replace(/^['"]|['"]$/g, ""))
    .filter(Boolean);
}

function parseFrontmatter(raw: string): {
  meta: Record<string, string>;
  body: string;
} {
  if (!raw.startsWith("---")) return { meta: {}, body: raw.trim() };
  const end = raw.indexOf("\n---", 3);
  if (end === -1) return { meta: {}, body: raw.trim() };
  const header = raw.slice(3, end).trim();
  const body = raw.slice(end + 4).trim();
  const meta: Record<string, string> = {};
  for (const line of header.split("\n")) {
    const match = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (match?.[1]) meta[match[1]] = match[2] ?? "";
  }
  return { meta, body };
}

function sectionsOf(body: string): Array<{ section: string; text: string }> {
  const lines = body.split("\n");
  const sections: Array<{ section: string; text: string }> = [];
  let current = { section: "Overview", text: "" };
  const flush = () => {
    const text = current.text.trim();
    if (text) sections.push({ ...current, text });
  };
  for (const line of lines) {
    const heading = line.match(/^##\s+(.+)$/);
    if (heading?.[1]) {
      flush();
      current = { section: heading[1].trim(), text: "" };
    } else if (!line.match(/^#\s+/)) {
      current.text += `${line}\n`;
    }
  }
  flush();
  return sections;
}

function loadKnowledge(): {
  docs: KnowledgeDoc[];
  chunks: KnowledgeChunk[];
  byId: Map<string, KnowledgeDoc>;
  chunksById: Map<string, KnowledgeChunk>;
} {
  const files = readdirSync(CONTENT_DIR)
    .filter((file) => file.endsWith(".md"))
    .sort();

  const docs: KnowledgeDoc[] = [];
  const chunks: KnowledgeChunk[] = [];
  const byId = new Map<string, KnowledgeDoc>();
  const chunksById = new Map<string, KnowledgeChunk>();

  for (const file of files) {
    const raw = readFileSync(path.join(CONTENT_DIR, file), "utf8");
    const { meta, body } = parseFrontmatter(raw);
    const id = meta.id ?? file.replace(/\.md$/, "");
    const doc: KnowledgeDoc = {
      id,
      title: meta.title ?? id,
      owner: meta.owner ?? "Northwind",
      updated: meta.updated ?? "unknown",
      tags: parseArray(meta.tags ?? ""),
      summary: meta.summary ?? "",
      body,
      path: `content/northwind/${file}`,
    };
    docs.push(doc);
    byId.set(id, doc);

    for (const { section, text } of sectionsOf(body)) {
      const chunk: KnowledgeChunk = {
        id: `${id}#${slugify(section)}`,
        docId: id,
        title: doc.title,
        section,
        text,
        tags: doc.tags,
        owner: doc.owner,
        updated: doc.updated,
      };
      chunks.push(chunk);
      chunksById.set(chunk.id, chunk);
    }
  }

  return { docs, chunks, byId, chunksById };
}

const knowledge = loadKnowledge();

export function listDocs(): KnowledgeDoc[] {
  return knowledge.docs;
}

export function listChunks(): KnowledgeChunk[] {
  return knowledge.chunks;
}

export function getDoc(id: string): KnowledgeDoc | undefined {
  return knowledge.byId.get(id);
}

export function getChunk(docId: string, section?: string): KnowledgeChunk | undefined {
  if (section) {
    const direct = knowledge.chunksById.get(`${docId}#${slugify(section)}`);
    if (direct) return direct;
  }
  return knowledge.chunks.find((chunk) => chunk.docId === docId);
}

function snippetAround(text: string, terms: string[]): string {
  const clean = text
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const lower = clean.toLowerCase();
  let index = -1;
  for (const term of terms) {
    const found = lower.indexOf(term);
    if (found !== -1 && (index === -1 || found < index)) index = found;
  }
  if (index === -1) return clean.slice(0, 280) + (clean.length > 280 ? "…" : "");
  const start = Math.max(0, index - 90);
  const end = Math.min(clean.length, index + 260);
  return `${start > 0 ? "…" : ""}${clean.slice(start, end)}${end < clean.length ? "…" : ""}`;
}

/**
 * A small, explainable lexical retriever. No embeddings, no external store:
 * a Northwind-sized handbook does not need one, and every match can be shown
 * to a person as evidence rather than hidden inside a similarity score.
 */
export function searchKnowledge(query: string, limit = 4): SearchHit[] {
  const terms = tokenize(query);
  const queryLower = query.toLowerCase();
  if (terms.length === 0) return [];

  const termCounts = new Map<string, number>();
  for (const term of terms) termCounts.set(term, (termCounts.get(term) ?? 0) + 1);

  const scored = knowledge.chunks.map((chunk) => {
    const titleTokens = tokenize(chunk.title);
    const sectionTokens = tokenize(chunk.section);
    const tagTokens = tokenize(chunk.tags.join(" "));
    const bodyTokens = tokenize(chunk.text);
    const bodyCounts = new Map<string, number>();
    for (const token of bodyTokens) bodyCounts.set(token, (bodyCounts.get(token) ?? 0) + 1);

    let score = 0;
    for (const [term, weight] of termCounts) {
      if (titleTokens.includes(term)) score += 5 * weight;
      if (sectionTokens.includes(term)) score += 4 * weight;
      if (tagTokens.includes(term)) score += 2.5 * weight;
      const inBody = bodyCounts.get(term) ?? 0;
      if (inBody > 0) score += Math.min(5, 0.8 + Math.log2(inBody + 1)) * weight;
    }
    // A direct phrase hit is a strong signal in a handbook this small.
    if (chunk.text.toLowerCase().includes(queryLower) && queryLower.length > 8) {
      score += 6;
    }
    // Keep long pages from winning just by being long.
    score = score / Math.sqrt(1 + bodyTokens.length / 180);
    return {
      chunk,
      score: Number(score.toFixed(3)),
      snippet: snippetAround(chunk.text, terms),
    };
  });

  return scored
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function evidenceForRule(rule: PolicyRule): Evidence {
  const doc = getDoc(rule.source);
  const chunk = getChunk(rule.source, rule.section);
  return {
    docId: rule.source,
    docTitle: doc?.title ?? rule.source,
    section: chunk?.section ?? rule.section,
    quote: rule.quote,
    owner: doc?.owner ?? "Northwind",
    updated: doc?.updated ?? "unknown",
    href: `northwind://handbook/${rule.source}`,
  };
}

export function knowledgeStats(): { docs: number; chunks: number } {
  return { docs: knowledge.docs.length, chunks: knowledge.chunks.length };
}
