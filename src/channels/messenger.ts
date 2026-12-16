import { graphPost, MetaSendError } from "./meta";
import type { IncomingMessage } from "./whatsapp";

// Facebook Messenger adapter: reads Page webhooks and sends replies as the Page.

type MsEvent = {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: { mid?: string; text?: string; is_echo?: boolean; quick_reply?: { payload?: string }; attachments?: unknown[] };
  postback?: { mid?: string; title?: string; payload?: string };
};

export function parseMessengerWebhook(body: unknown): IncomingMessage[] {
  const data = body as { object?: string; entry?: { id?: string; messaging?: MsEvent[] }[] };
  if (data?.object !== "page") return [];
  const out: IncomingMessage[] = [];
  for (const entry of data.entry ?? []) {
    for (const e of entry.messaging ?? []) {
      const pageId = e.recipient?.id ?? entry.id;
      const customerId = e.sender?.id;
      // Echoes are copies of messages the Page itself sent: never answer them.
      if (!pageId || !customerId || e.message?.is_echo) continue;
      const mid = e.message?.mid ?? e.postback?.mid;
      if (!mid) continue; // delivery/read receipts and other events
      const text = e.message?.text ?? e.postback?.title ?? "";
      out.push({
        channel: "MESSENGER",
        accountId: pageId,
        customerId,
        externalId: mid,
        text: text.slice(0, 4000),
        kind: text ? "text" : "unsupported",
        timestamp: e.timestamp ? new Date(e.timestamp) : new Date(),
      });
    }
  }
  return out;
}

// Messenger allows up to 2000 characters per message: longer replies are split.
export function splitText(text: string, max = 2000): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    let cut = rest.lastIndexOf("\n", max);
    if (cut < max / 2) cut = rest.lastIndexOf(" ", max);
    if (cut < max / 2) cut = max;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

export async function sendMessengerText(to: string, text: string): Promise<string> {
  const token = process.env.MESSENGER_PAGE_TOKEN;
  const pageId = process.env.MESSENGER_PAGE_ID;
  if (!token || !pageId) throw new MetaSendError("MESSENGER_PAGE_TOKEN or MESSENGER_PAGE_ID is empty in .env", false);
  let lastId = "";
  for (const part of splitText(text)) {
    const res = await graphPost(`${pageId}/messages`, token, {
      recipient: { id: to },
      messaging_type: "RESPONSE", // a reply inside the 24-hour window
      message: { text: part },
    });
    lastId = String(res.message_id ?? "");
  }
  return lastId;
}
