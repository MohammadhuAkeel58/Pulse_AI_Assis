import type { PrismaClient } from "@prisma/client";

const WINDOW_MS = 24 * 60 * 60 * 1000;

export function windowOpen(lastCustomerMessageAt: Date | null, now = new Date()) {
  return !!lastCustomerMessageAt && now.getTime() - lastCustomerMessageAt.getTime() <= WINDOW_MS;
}

export class InboxError extends Error {}

// A staff member writes to the customer. The chat becomes HUMAN_ACTIVE, so
// the AI stays quiet until staff hand it back. Returns the message to send
// (null for test chats, which are only shown in the dashboard).
export async function staffReply(
  db: PrismaClient,
  businessId: string,
  conversationId: string,
  text: string,
  now = new Date(),
): Promise<{ messageId: string; send: boolean }> {
  const clean = text.trim().slice(0, 4000);
  if (!clean) throw new InboxError("Write a message first.");
  const conv = await db.conversation.findFirst({ where: { id: conversationId, businessId } });
  if (!conv) throw new InboxError("Chat not found.");
  const realChannel = conv.channel !== "TEST";
  if (realChannel && !windowOpen(conv.lastCustomerMessageAt, now)) {
    throw new InboxError("More than 24 hours since the customer's last message: WhatsApp does not allow a normal reply.");
  }
  const [msg] = await db.$transaction([
    db.message.create({
      data: { businessId, conversationId, sender: "STAFF", text: clean, delivery: realChannel ? "PENDING" : "NONE" },
    }),
    db.conversation.updateMany({ where: { id: conversationId, businessId }, data: { state: "HUMAN_ACTIVE" } }),
  ]);
  return { messageId: msg.id, send: realChannel };
}

export async function takeOver(db: PrismaClient, businessId: string, conversationId: string) {
  await db.conversation.updateMany({ where: { id: conversationId, businessId }, data: { state: "HUMAN_ACTIVE" } });
}

// Staff hands the chat back: the AI answers the customer's next message.
// The pre-built questions are not asked again.
export async function handBackToAi(db: PrismaClient, businessId: string, conversationId: string) {
  await db.conversation.updateMany({
    where: { id: conversationId, businessId },
    data: { state: "AI_ACTIVE", handoverReason: null, flowStage: "DONE" },
  });
}
