import type { PrismaClient } from "@prisma/client";
import { replyToConversation, type ChatFn } from "./ai/agent";
import type { Embedder } from "./ai/openai";
import { runFlow } from "./flow";

export type RespondResult =
  | { status: "replied"; by: "questions" | "ai"; reply: string; handedOver: boolean; messageId: string }
  | { status: "skipped"; reason: "ai_off" | "human_mode" | "not_found" };

// The one place that decides how to answer a customer message, for every
// channel: pre-built questions first, then the AI. Never answers when the
// automation is switched off or a human has the chat.
export async function respondToCustomer(opts: {
  db: PrismaClient;
  businessId: string;
  conversationId: string;
  text: string;
  chat?: ChatFn;
  embed?: Embedder;
}): Promise<RespondResult> {
  // Test chat replies are only shown in the dashboard; real channels must be sent.
  const { db, businessId, conversationId } = opts;
  const business = await db.business.findFirst({ where: { id: businessId } });
  const conv = await db.conversation.findFirst({ where: { id: conversationId, businessId } });
  if (!business || !conv) return { status: "skipped", reason: "not_found" };
  if (!business.aiEnabled) return { status: "skipped", reason: "ai_off" };
  if (conv.state !== "AI_ACTIVE") return { status: "skipped", reason: "human_mode" };
  const delivery = conv.channel === "TEST" ? "NONE" : "PENDING";

  const flow = await runFlow(db, businessId, conversationId, opts.text);
  if (flow.handled) {
    const saved = await db.message.create({
      data: { businessId, conversationId, sender: "AI", text: flow.reply, delivery },
    });
    return { status: "replied", by: "questions", reply: flow.reply, handedOver: flow.finished, messageId: saved.id };
  }

  const r = await replyToConversation({ db, businessId, conversationId, chat: opts.chat, embed: opts.embed, delivery });
  return r.status === "replied" ? { ...r, by: "ai" } : r;
}
