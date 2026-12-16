import type { PrismaClient } from "@prisma/client";
import { parseWhatsAppWebhook } from "../channels/whatsapp";
import { parseMessengerWebhook } from "../channels/messenger";
import { findBusinessForAccount } from "../lib/tenants";
import { getOrCreateConversation, saveCustomerMessage } from "../lib/conversations";
import { UNSUPPORTED_TEXT } from "../jobs/handlers";

// Saves every new customer message from a Meta webhook and queues it for the
// worker. Duplicates (Meta sometimes sends the same message twice) are skipped.
// Message text is stored as information only; it is never treated as instructions.
export async function ingestMetaWebhook(
  db: PrismaClient,
  body: unknown,
  enqueue: (messageId: string) => Promise<void>,
): Promise<{ saved: number; duplicates: number; ignored: number }> {
  const result = { saved: 0, duplicates: 0, ignored: 0 };
  for (const m of [...parseWhatsAppWebhook(body), ...parseMessengerWebhook(body)]) {
    const business = await findBusinessForAccount(db, m.channel, m.accountId);
    if (!business) {
      result.ignored++;
      continue;
    }
    const conv = await getOrCreateConversation(db, business.id, m.channel, m.customerId, m.customerName);
    const text = m.kind === "text" ? m.text : UNSUPPORTED_TEXT;
    const saved = await saveCustomerMessage(db, business.id, conv.id, text, m.externalId);
    if (!saved) {
      result.duplicates++;
      continue;
    }
    await enqueue(saved.id);
    result.saved++;
  }
  return result;
}
