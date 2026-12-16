import type { Channel, PrismaClient } from "@prisma/client";
import { respondToCustomer } from "../lib/respond";
import { MetaSendError } from "../channels/meta";
import { sendWhatsAppText } from "../channels/whatsapp";
import { sendMessengerText } from "../channels/messenger";

// Stored instead of text when a customer sends a photo, voice note, sticker...
export const UNSUPPORTED_TEXT = "[non-text message]";
const UNSUPPORTED_REPLY: Record<string, string> = {
  en: "Sorry, I can only read text messages. Please type your message.",
  si: "සමාවන්න, මට කියවිය හැක්කේ ලිඛිත පණිවිඩ පමණයි. කරුණාකර ඔබේ පණිවිඩය ටයිප් කරන්න.",
  ta: "மன்னிக்கவும், என்னால் எழுத்துச் செய்திகளை மட்டுமே படிக்க முடியும். உங்கள் செய்தியைத் தட்டச்சு செய்யவும்.",
};

const WINDOW_MS = 24 * 60 * 60 * 1000; // Meta only allows free-form replies within 24 hours

export type Sender = (channel: Channel, customerId: string, text: string) => Promise<string>;

export const sendToChannel: Sender = async (channel, customerId, text) => {
  if (channel === "WHATSAPP") return sendWhatsAppText(customerId, text);
  if (channel === "MESSENGER") return sendMessengerText(customerId, text);
  throw new MetaSendError(`Sending on ${channel} is not built yet.`, false);
};

// Job 1: decide the reply to one customer message (questions or AI).
// Safe to run twice: the message is "claimed" first, so it is answered once.
export async function handleIncoming(
  db: PrismaClient,
  messageId: string,
  respond: typeof respondToCustomer = respondToCustomer,
): Promise<{ replyMessageId?: string }> {
  const msg = await db.message.findFirst({ where: { id: messageId, sender: "CUSTOMER" }, include: { conversation: true } });
  if (!msg || msg.handledAt) return {};
  const claimed = await db.message.updateMany({
    where: { id: msg.id, businessId: msg.businessId, handledAt: null },
    data: { handledAt: new Date() },
  });
  if (claimed.count === 0) return {}; // another worker took it

  try {
    if (msg.text === UNSUPPORTED_TEXT) {
      const [business, conv] = [
        await db.business.findFirst({ where: { id: msg.businessId } }),
        msg.conversation,
      ];
      if (!business?.aiEnabled || conv.state !== "AI_ACTIVE") return {};
      const reply = await db.message.create({
        data: {
          businessId: msg.businessId,
          conversationId: msg.conversationId,
          sender: "AI",
          text: UNSUPPORTED_REPLY[conv.language ?? "en"] ?? UNSUPPORTED_REPLY.en,
          delivery: "PENDING",
        },
      });
      return { replyMessageId: reply.id };
    }
    const r = await respond({ db, businessId: msg.businessId, conversationId: msg.conversationId, text: msg.text });
    return r.status === "replied" ? { replyMessageId: r.messageId } : {};
  } catch (err) {
    // Let the queue retry this message later.
    await db.message.updateMany({ where: { id: msg.id, businessId: msg.businessId }, data: { handledAt: null } });
    throw err;
  }
}

// Job 2: send one saved reply. Only PENDING replies are sent, so a retry
// never sends the same reply twice once it has been marked SENT.
export async function handleSend(
  db: PrismaClient,
  messageId: string,
  send: Sender = sendToChannel,
  now: Date = new Date(),
): Promise<"sent" | "skipped" | "failed"> {
  const msg = await db.message.findFirst({
    where: { id: messageId, sender: { in: ["AI", "STAFF"] }, delivery: "PENDING" },
    include: { conversation: true },
  });
  if (!msg) return "skipped";
  const conv = msg.conversation;
  const mark = (data: { delivery: "SENT" | "FAILED" | "PENDING"; deliveryError?: string | null; externalId?: string | null }) =>
    db.message.updateMany({ where: { id: msg.id, businessId: msg.businessId }, data });

  if (!conv.lastCustomerMessageAt || now.getTime() - conv.lastCustomerMessageAt.getTime() > WINDOW_MS) {
    await mark({ delivery: "FAILED", deliveryError: "Outside the 24-hour reply window." });
    return "failed";
  }
  try {
    const externalId = await send(conv.channel, conv.customerId, msg.text);
    await mark({ delivery: "SENT", deliveryError: null, externalId: externalId || null });
    return "sent";
  } catch (err) {
    const text = err instanceof Error ? err.message : String(err);
    if (err instanceof MetaSendError && !err.retryable) {
      await mark({ delivery: "FAILED", deliveryError: text.slice(0, 500) });
      return "failed";
    }
    await mark({ delivery: "PENDING", deliveryError: text.slice(0, 500) });
    throw err; // temporary problem: the queue retries
  }
}
