import { PrismaClient } from "@prisma/client";
import { createHash, randomUUID } from "node:crypto";
import type { Embedder } from "@/lib/ai/openai";

export const db = new PrismaClient();

export async function makeBusiness(name: string) {
  return db.business.create({ data: { name, slug: `${name.toLowerCase()}-${randomUUID()}` } });
}

// Fake "meaning" vectors: texts that share words get similar vectors.
// Lets us test knowledge search without calling OpenAI.
export const fakeEmbed: Embedder = async (texts) =>
  texts.map((t) => {
    const v = new Array(1536).fill(0);
    for (const w of t.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
      v[createHash("md5").update(w).digest().readUInt16BE(0) % 1536] += 1;
    }
    const len = Math.hypot(...v) || 1;
    return v.map((x) => x / len);
  });
