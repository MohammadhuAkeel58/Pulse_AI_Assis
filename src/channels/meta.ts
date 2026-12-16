import crypto from "node:crypto";

// Shared by WhatsApp, Messenger and Instagram (all come from Meta).

export const GRAPH_URL = process.env.GRAPH_URL || "https://graph.facebook.com/v27.0";

// Proves a webhook request really came from Meta (signed with the app secret).
export function isFromMeta(rawBody: Buffer, signature: string | undefined, appSecret: string): boolean {
  if (!signature || !appSecret) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Meta checks the webhook address once, when you press "Verify and save".
export function verifyChallenge(params: URLSearchParams, verifyToken: string): string | null {
  if (!verifyToken) return null;
  if (params.get("hub.mode") === "subscribe" && params.get("hub.verify_token") === verifyToken) {
    return params.get("hub.challenge") ?? "";
  }
  return null;
}

export class MetaSendError extends Error {
  constructor(
    message: string,
    // false = retrying will not help (e.g. bad token, outside 24h window)
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

export async function graphPost(path: string, token: string, body: unknown): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`${GRAPH_URL}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    throw new MetaSendError(`Network problem: ${err instanceof Error ? err.message : err}`, true);
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const e = (json.error ?? {}) as { message?: string; code?: number };
    // 429 / 5xx are temporary. 401/403/400 (bad token, bad number, window closed) are not.
    const retryable = res.status === 429 || res.status >= 500;
    throw new MetaSendError(`Meta error ${res.status}${e.code ? ` (code ${e.code})` : ""}: ${e.message ?? "unknown"}`, retryable);
  }
  return json;
}
