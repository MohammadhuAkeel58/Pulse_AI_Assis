import OpenAI from "openai";

// Which AI company we use is set in .env, so it can change without code changes.
// Works with any service that speaks the OpenAI format:
//   Google Gemini: AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
//   OpenAI:        leave AI_BASE_URL empty
const BASE_URL = process.env.AI_BASE_URL || undefined;
const IS_GEMINI = BASE_URL?.includes("generativelanguage.googleapis.com") ?? false;

export const CHAT_MODEL =
  process.env.AI_CHAT_MODEL || process.env.OPENAI_MODEL || (IS_GEMINI ? "gemini-3.5-flash-lite" : "gpt-5-mini");
export const EMBEDDING_MODEL =
  process.env.AI_EMBEDDING_MODEL || (IS_GEMINI ? "gemini-embedding-001" : "text-embedding-3-small");
// Must match vector(1536) in the database.
export const EMBEDDING_DIMENSIONS = 1536;

let client: OpenAI | null = null;

export class MissingKeyError extends Error {
  constructor() {
    super("The AI key is empty. Fill in the AI_API_KEY= line in .env and restart.");
  }
}

function apiKey() {
  return process.env.AI_API_KEY || process.env.OPENAI_API_KEY || "";
}

export function hasAiKey() {
  return apiKey() !== "";
}

export function getOpenAI(): OpenAI {
  const key = apiKey();
  if (!key) throw new MissingKeyError();
  client ??= new OpenAI({ apiKey: key, baseURL: BASE_URL });
  return client;
}

// Minimal shape we use, so tests can pass a fake instead of the real API.
export type Embedder = (texts: string[]) => Promise<number[][]>;

export const openaiEmbedder: Embedder = async (texts) => {
  const res = await getOpenAI().embeddings.create({
    model: EMBEDDING_MODEL,
    input: texts,
    dimensions: EMBEDDING_DIMENSIONS,
  });
  const vectors = res.data.map((d) => d.embedding);
  if (vectors.some((v) => v.length !== EMBEDDING_DIMENSIONS)) {
    throw new Error(`The embedding model returned the wrong size (expected ${EMBEDDING_DIMENSIONS}).`);
  }
  return vectors;
};
