import type { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import type { Embedder } from "./ai/openai";

// Splits long text into overlapping pieces of about `size` characters,
// preferring to cut between paragraphs and sentences.
export function chunkText(input: string, size = 1000, overlap = 150): string[] {
  const clean = input.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!clean) return [];
  if (clean.length <= size) return [clean];
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + size, clean.length);
    if (end < clean.length) {
      const window = clean.slice(start, end);
      const cut = Math.max(window.lastIndexOf("\n\n"), window.lastIndexOf(". "), window.lastIndexOf("\n"));
      if (cut > size * 0.5) end = start + cut + 1;
    }
    chunks.push(clean.slice(start, end).trim());
    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks.filter(Boolean);
}

const toVector = (v: number[]) => `[${v.join(",")}]`;

export async function addDocument(
  db: PrismaClient,
  embed: Embedder,
  businessId: string,
  input: { title: string; content: string; source?: string },
) {
  const pieces = chunkText(input.content);
  if (pieces.length === 0) throw new Error("The document has no text.");
  // Embed first, so a failure leaves nothing half-saved.
  const vectors: number[][] = [];
  for (let i = 0; i < pieces.length; i += 96) vectors.push(...(await embed(pieces.slice(i, i + 96))));

  return db.$transaction(async (tx) => {
    const doc = await tx.knowledgeDoc.create({
      data: { businessId, title: input.title, content: input.content, source: input.source ?? "manual" },
    });
    for (let i = 0; i < pieces.length; i++) {
      await tx.$executeRaw`
        INSERT INTO "KnowledgeChunk" (id, "businessId", "docId", content, embedding)
        VALUES (${randomUUID()}, ${businessId}, ${doc.id}, ${pieces[i]}, ${toVector(vectors[i])}::vector)`;
    }
    return { doc, chunks: pieces.length };
  });
}

export type KnowledgeHit = { title: string; source: string; content: string; score: number };

// Finds the pieces of documents closest in meaning to the question.
export async function searchKnowledge(
  db: PrismaClient,
  embed: Embedder,
  businessId: string,
  query: string,
  limit = 5,
  minScore = 0.3,
): Promise<KnowledgeHit[]> {
  const [vector] = await embed([query]);
  const rows = await db.$queryRaw<KnowledgeHit[]>`
    SELECT d.title, d.source, c.content,
           (1 - (c.embedding <=> ${toVector(vector)}::vector))::float AS score
    FROM "KnowledgeChunk" c
    JOIN "KnowledgeDoc" d ON d.id = c."docId" AND d."businessId" = c."businessId"
    WHERE c."businessId" = ${businessId} AND c.embedding IS NOT NULL
    ORDER BY c.embedding <=> ${toVector(vector)}::vector
    LIMIT ${limit}`;
  return rows.filter((r) => r.score >= minScore);
}

// Downloads a web page and keeps only its readable text.
export async function fetchPageText(url: string): Promise<{ title: string; text: string }> {
  const u = new URL(url);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Only http(s) links are allowed.");
  const res = await fetch(u, { signal: AbortSignal.timeout(15000), redirect: "follow" });
  if (!res.ok) throw new Error(`The page answered with error ${res.status}.`);
  const html = (await res.text()).slice(0, 2_000_000);
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || u.hostname;
  const text = html
    .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
  return { title: decodeTitle(title), text };
}

const decodeTitle = (t: string) => t.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
