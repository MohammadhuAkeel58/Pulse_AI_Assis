// Webhook receiver for Meta (WhatsApp now; Messenger and Instagram later).
// This is the ONLY program reachable from the internet (through ngrok).
// It saves each message, queues it, and answers Meta immediately.
// The worker (src/worker/index.ts) does the slow work: questions, AI, sending.
//
// Run with:  npm run webhook
import http from "node:http";
import { db } from "../lib/db";
import { isFromMeta, verifyChallenge } from "../channels/meta";
import { enqueueIncoming, getBoss } from "../jobs/queue";
import { ingestMetaWebhook } from "./ingest";

const { VERIFY_TOKEN = "", APP_SECRET = "", PORT = "3000" } = process.env;
const MAX_BODY = 1024 * 1024; // 1 MB

if (!VERIFY_TOKEN || !APP_SECRET || !process.env.DATABASE_URL) {
  console.error("Missing VERIFY_TOKEN, APP_SECRET or DATABASE_URL in .env");
  process.exit(1);
}

async function readBody(req: http.IncomingMessage): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) return null;
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/webhook") return res.writeHead(404).end();

  if (req.method === "GET") {
    const challenge = verifyChallenge(url.searchParams, VERIFY_TOKEN);
    if (challenge === null) return res.writeHead(403).end();
    console.log("Webhook verified by Meta.");
    return res.writeHead(200, { "Content-Type": "text/plain" }).end(challenge);
  }
  if (req.method !== "POST") return res.writeHead(405).end();

  const raw = await readBody(req);
  if (!raw) return res.writeHead(413).end();
  if (!isFromMeta(raw, req.headers["x-hub-signature-256"] as string | undefined, APP_SECRET)) {
    console.log("Rejected a request: wrong signature.");
    return res.writeHead(401).end();
  }

  try {
    const r = await ingestMetaWebhook(db, JSON.parse(raw.toString("utf8")), enqueueIncoming);
    if (r.saved || r.duplicates || r.ignored) {
      console.log(`Webhook: ${r.saved} new, ${r.duplicates} duplicate, ${r.ignored} not for us`);
    }
    res.writeHead(200).end();
  } catch (err) {
    // 500 makes Meta send it again later; duplicates are skipped, so that is safe.
    console.error("Could not save webhook:", err instanceof Error ? err.message : err);
    res.writeHead(500).end();
  }
});

async function main() {
  await getBoss(); // make sure the queue is ready before accepting messages
  server.listen(Number(PORT), () => console.log(`Webhook receiver listening on port ${PORT}`));
}

main().catch((err) => {
  console.error("Webhook receiver could not start:", err instanceof Error ? err.message : err);
  process.exit(1);
});

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    server.close();
    getBoss().then((b) => b.stop()).finally(() => process.exit(0));
  });
}
