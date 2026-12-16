import type { Channel, PrismaClient } from "@prisma/client";

export async function getOrCreateConversation(
  db: PrismaClient,
  businessId: string,
  channel: Channel,
  customerId: string,
  customerName?: string,
) {
  return db.conversation.upsert({
    where: { businessId_channel_customerId: { businessId, channel, customerId } },
    update: customerName ? { customerName } : {},
    create: { businessId, channel, customerId, customerName },
  });
}

// Saves an incoming customer message. Returns null if this exact message
// (same channel message id) was already saved, so it is never answered twice.
export async function saveCustomerMessage(
  db: PrismaClient,
  businessId: string,
  conversationId: string,
  text: string,
  externalId?: string,
) {
  try {
    const [message] = await db.$transaction([
      db.message.create({ data: { businessId, conversationId, sender: "CUSTOMER", text, externalId } }),
      db.conversation.updateMany({
        where: { id: conversationId, businessId },
        data: { lastCustomerMessageAt: new Date() },
      }),
    ]);
    return message;
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return null; // duplicate
    throw err;
  }
}

// Staff hands the chat back to the AI.
export async function returnToAi(db: PrismaClient, businessId: string, conversationId: string) {
  await db.conversation.updateMany({
    where: { id: conversationId, businessId },
    data: { state: "AI_ACTIVE", handoverReason: null },
  });
}
