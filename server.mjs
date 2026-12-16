// Connection test for WhatsApp + Facebook Messenger + Instagram.
// It prints every customer message and sends back one simple reply.
// Run with:  node --env-file=.env server.mjs
import http from "node:http";
import crypto from "node:crypto";

const {
  VERIFY_TOKEN,
  APP_SECRET,
  WHATSAPP_TOKEN,
  WHATSAPP_PHONE_NUMBER_ID,
  PAGE_ID,
  PAGE_TOKEN,
  INSTAGRAM_TOKEN,
  GRAPH_URL = "https://graph.facebook.com/v27.0",
  PORT = "3000",
} = process.env;

if (!VERIFY_TOKEN || !APP_SECRET) {
  console.error("Missing VERIFY_TOKEN or APP_SECRET in the .env file.");
  process.exit(1);
}

const REPLY = "Connection works! We received your message.";
let instagramId = null; // found automatically at startup
const seen = new Set(); // Meta can send the same message twice

// Proves the request really came from Meta.
function isFromMeta(rawBody, signature = "") {
  const expected =
    "sha256=" + crypto.createHmac("sha256", APP_SECRET).update(rawBody).digest("hex");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function send(path, token, body) {
  const res = await fetch(`${GRAPH_URL}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Meta error ${res.status}: ${await res.text()}`);
  console.log("  Reply sent.");
}

// Finds your Instagram account and asks Meta to deliver its messages here.
async function connectInstagram() {
  const headers = { Authorization: `Bearer ${INSTAGRAM_TOKEN}` };
  const call = async (path, method) => {
    const res = await fetch(`${GRAPH_URL}/${path}`, {
      method,
      headers,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Meta error ${res.status}: ${await res.text()}`);
    return res.json();
  };
  const accounts = (await call("me/assigned_instagram_accounts", "GET")).data ?? [];
  if (accounts.length === 0) throw new Error("this token has no Instagram account.");
  if (accounts.length > 1) console.log("More than one Instagram account found. Using the first.");
  instagramId = accounts[0].id;
  await call(`${instagramId}/subscribed_apps?subscribed_fields=messages`, "POST");
  console.log(`Instagram connected (account ID ${instagramId}).`);
}

async function handle(data) {
  for (const entry of data.entry ?? []) {
    if (data.object === "whatsapp_business_account") {
      for (const change of entry.changes ?? []) {
        for (const m of change.value?.messages ?? []) {
          if (seen.has(m.id)) continue;
          seen.add(m.id);
          console.log(`[WhatsApp] ${m.from}: ${m.text?.body ?? `(${m.type})`}`);
          if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
            console.log("  No reply: WhatsApp values are missing in .env");
            continue;
          }
          await send(`${WHATSAPP_PHONE_NUMBER_ID}/messages`, WHATSAPP_TOKEN, {
            messaging_product: "whatsapp",
            to: m.from,
            type: "text",
            text: { body: REPLY },
          });
        }
      }
    }
    if (data.object === "page") {
      for (const e of entry.messaging ?? []) {
        const m = e.message;
        if (!m || m.is_echo || seen.has(m.mid)) continue; // skip our own replies
        seen.add(m.mid);
        console.log(`[Messenger] ${e.sender.id}: ${m.text ?? "(attachment)"}`);
        if (!PAGE_TOKEN || !PAGE_ID) {
          console.log("  No reply: Messenger values are missing in .env");
          continue;
        }
        await send(`${PAGE_ID}/messages`, PAGE_TOKEN, {
          recipient: { id: e.sender.id },
          messaging_type: "RESPONSE",
          message: { text: REPLY },
        });
      }
    }
    if (data.object === "instagram") {
      for (const e of entry.messaging ?? []) {
        const m = e.message;
        if (!m || m.is_echo || m.is_deleted || seen.has(m.mid)) continue;
        seen.add(m.mid);
        console.log(`[Instagram] ${e.sender.id}: ${m.text ?? "(attachment)"}`);
        if (!instagramId) {
          console.log("  No reply: Instagram is not connected. Check INSTAGRAM_TOKEN.");
          continue;
        }
        await send(`${instagramId}/messages`, INSTAGRAM_TOKEN, {
          recipient: { id: e.sender.id },
          message: { text: REPLY },
        });
      }
    }
  }
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname !== "/webhook") return res.writeHead(404).end();

    // Meta checks the address once when you press "Verify and save".
    if (req.method === "GET") {
      const q = url.searchParams;
      if (q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === VERIFY_TOKEN) {
        console.log("Webhook verified by Meta.");
        return res.writeHead(200, { "Content-Type": "text/plain" }).end(q.get("hub.challenge"));
      }
      return res.writeHead(403).end();
    }

    if (req.method !== "POST") return res.writeHead(405).end();

    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    if (!isFromMeta(raw, req.headers["x-hub-signature-256"])) {
      console.log("Rejected a request: wrong signature. Check APP_SECRET.");
      return res.writeHead(401).end();
    }

    res.writeHead(200).end(); // tell Meta "received" immediately, then work
    try {
      await handle(JSON.parse(raw.toString("utf8")));
    } catch (err) {
      console.error("Problem:", err.message);
    }
  })
  .listen(Number(PORT), () => {
    console.log(`Waiting for messages on port ${PORT}...`);
    if (INSTAGRAM_TOKEN) {
      connectInstagram().catch((err) => console.error("Instagram problem:", err.message));
    }
  });