import OpenAI from "openai";

export const CHAT_MODEL = process.env.OPENAI_MODEL || "gpt-5-mini";
export const EMBEDDING_MODEL = "text-embedding-3-small"; // 1536 numbers, matches the database

let client: OpenAI | null = null;

export class MissingKeyError extends Error {
  constructor() {
    super("OPENAI_API_KEY is empty. Add it to the OPENAI_API_KEY= line in .env and restart.");
  }
}

export function getOpenAI(): OpenAI {
  if (!process.env.OPENAI_API_KEY) throw new MissingKeyError();
  client ??= new OpenAI();
  return client;
}

// Minimal shape we use, so tests can pass a fake instead of the real API.
export type Embedder = (texts: string[]) => Promise<number[][]>;

export const openaiEmbedder: Embedder = async (texts) => {
  const res = await getOpenAI().embeddings.create({ model: EMBEDDING_MODEL, input: texts });
  return res.data.map((d) => d.embedding);
};
