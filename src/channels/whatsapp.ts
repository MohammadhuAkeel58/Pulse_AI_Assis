import { graphPost, MetaSendError } from "./meta";

// WhatsApp adapter: turns Meta's webhook data into simple messages, and sends replies.

export type IncomingMessage = {
  channel: "WHATSAPP" | "MESSENGER";
  accountId: string; // our WhatsApp phone number ID or Facebook Page ID (which business it is for)
  customerId: string; // customer's WhatsApp number, or their Messenger ID for our Page
  customerName?: string;
  externalId: string; // WhatsApp message id, used to skip duplicates
  text: string; // empty when the customer sent something we cannot read
  kind: "text" | "unsupported";
  timestamp: Date;
};

type WaValue = {
  metadata?: { phone_number_id?: string };
  contacts?: { wa_id?: string; profile?: { name?: string } }[];
  messages?: {
    id: string;
    from: string;
    timestamp?: string;
    type: string;
    text?: { body?: string };
    button?: { text?: string };
    interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  }[];
};

export function parseWhatsAppWebhook(body: unknown): IncomingMessage[] {
  const data = body as { object?: string; entry?: { changes?: { field?: string; value?: WaValue }[] }[] };
  if (data?.object !== "whatsapp_business_account") return [];
  const out: IncomingMessage[] = [];
  for (const entry of data.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const v = change.value;
      const accountId = v?.metadata?.phone_number_id;
      if (!v || !accountId) continue;
      // Delivery/read receipts ("statuses") have no messages and are skipped.
      for (const m of v.messages ?? []) {
        const text =
          m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "";
        out.push({
          channel: "WHATSAPP",
          accountId,
          customerId: m.from,
          customerName: v.contacts?.find((c) => c.wa_id === m.from)?.profile?.name,
          externalId: m.id,
          text: text.slice(0, 4000),
          kind: text ? "text" : "unsupported",
          timestamp: m.timestamp ? new Date(Number(m.timestamp) * 1000) : new Date(),
        });
      }
    }
  }
  return out;
}

export async function sendWhatsAppText(to: string, text: string): Promise<string> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneId) throw new MetaSendError("WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID is empty in .env", false);
  const res = await graphPost(`${phoneId}/messages`, token, {
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: { body: text.slice(0, 4096), preview_url: false },
  });
  const id = (res.messages as { id?: string }[] | undefined)?.[0]?.id;
  return id ?? "";
}
