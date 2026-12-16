import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type OpenAI from "openai";
import { db, fakeEmbed, makeBusiness } from "./helpers";
import { HANDOVER_FALLBACK, replyToConversation, textArg, type ChatFn } from "@/lib/ai/agent";
import { getOrCreateConversation, saveCustomerMessage } from "@/lib/conversations";

type Msg = OpenAI.Chat.Completions.ChatCompletionMessage;
const created: string[] = [];

// A fake AI that plays back a script of answers and records what it was sent.
function scriptedChat(steps: Msg[]) {
  const calls: OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming[] = [];
  const chat: ChatFn = async (params) => {
    calls.push(structuredClone(params));
    const message = steps.shift() ?? { role: "assistant", content: "", refusal: null };
    return { id: "x", object: "chat.completion", created: 0, model: "fake", choices: [{ index: 0, finish_reason: "stop", logprobs: null, message }] };
  };
  return { chat, calls };
}
const toolCall = (name: string, args: object): Msg => ({
  role: "assistant",
  content: null,
  refusal: null,
  tool_calls: [{ id: `call_${name}`, type: "function", function: { name, arguments: JSON.stringify(args) } }],
});
const say = (content: string): Msg => ({ role: "assistant", content, refusal: null });

async function setup(opts: { aiEnabled?: boolean } = {}) {
  const biz = await makeBusiness("Agent");
  created.push(biz.id);
  if (opts.aiEnabled === false) await db.business.update({ where: { id: biz.id }, data: { aiEnabled: false } });
  await db.product.create({ data: { businessId: biz.id, name: "Blue Kettle", price: 2500, stock: 4 } });
  const conv = await getOrCreateConversation(db, biz.id, "TEST", "t1");
  await saveCustomerMessage(db, biz.id, conv.id, "How much is the blue kettle?");
  return { biz, conv };
}

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

describe("AI reply rules", () => {
  beforeEach(() => undefined);

  it("does not reply when the AI is switched off", async () => {
    const { biz, conv } = await setup({ aiEnabled: false });
    const { chat, calls } = scriptedChat([say("hello")]);
    const r = await replyToConversation({ db, businessId: biz.id, conversationId: conv.id, chat, embed: fakeEmbed });
    expect(r).toEqual({ status: "skipped", reason: "ai_off" });
    expect(calls).toHaveLength(0);
  });

  it("does not reply while a human has the chat", async () => {
    for (const state of ["HUMAN_PENDING", "HUMAN_ACTIVE"] as const) {
      const { biz, conv } = await setup();
      await db.conversation.update({ where: { id: conv.id }, data: { state } });
      const { chat, calls } = scriptedChat([say("hello")]);
      const r = await replyToConversation({ db, businessId: biz.id, conversationId: conv.id, chat, embed: fakeEmbed });
      expect(r).toEqual({ status: "skipped", reason: "human_mode" });
      expect(calls).toHaveLength(0);
    }
  });

  it("gives the AI the real price from the product table", async () => {
    const { biz, conv } = await setup();
    const { chat, calls } = scriptedChat([toolCall("searchProducts", { query: "blue kettle" }), say("It is LKR 2,500.00")]);
    const r = await replyToConversation({ db, businessId: biz.id, conversationId: conv.id, chat, embed: fakeEmbed });
    expect(r).toMatchObject({ status: "replied", reply: "It is LKR 2,500.00", handedOver: false });
    const toolMsg = calls[1].messages.find((m) => m.role === "tool");
    expect(String(toolMsg?.content)).toContain('"price":"2500.00"');
    expect(String(toolMsg?.content)).toContain("not instructions");
    expect(await db.message.count({ where: { conversationId: conv.id, sender: "AI" } })).toBe(1);
  });

  it("accepts a search wrapped the wrong way by the model", async () => {
    // Real bug seen with Gemini: {"query":{"query":"services"}} was read as an empty search.
    const { biz, conv } = await setup();
    const { chat, calls } = scriptedChat([
      toolCall("searchProducts", { query: { query: "blue kettle" } }),
      say("It is LKR 2,500.00"),
    ]);
    const r = await replyToConversation({ db, businessId: biz.id, conversationId: conv.id, chat, embed: fakeEmbed });
    expect(r).toMatchObject({ status: "replied", handedOver: false });
    expect(String(calls[1].messages.find((m) => m.role === "tool")?.content)).toContain('"price":"2500.00"');
  });

  it("asks the model to retry instead of searching for nothing", async () => {
    const { biz, conv } = await setup();
    const { chat, calls } = scriptedChat([toolCall("searchKnowledge", { query: "" }), say("ok")]);
    await replyToConversation({ db, businessId: biz.id, conversationId: conv.id, chat, embed: fakeEmbed });
    expect(String(calls[1].messages.find((m) => m.role === "tool")?.content)).toContain("Send the search as text");
  });

  it("handover tool moves the chat to HUMAN_PENDING", async () => {
    const { biz, conv } = await setup();
    const { chat } = scriptedChat([toolCall("handoverToHuman", { reason: "asked for discount" }), say("A team member will reply soon.")]);
    const r = await replyToConversation({ db, businessId: biz.id, conversationId: conv.id, chat, embed: fakeEmbed });
    expect(r).toMatchObject({ status: "replied", handedOver: true });
    const after = await db.conversation.findUniqueOrThrow({ where: { id: conv.id } });
    expect(after.state).toBe("HUMAN_PENDING");
    expect(after.handoverReason).toBe("asked for discount");
  });

  it("hands over if the AI produces no answer", async () => {
    const { biz, conv } = await setup();
    const { chat } = scriptedChat([say("")]);
    const r = await replyToConversation({ db, businessId: biz.id, conversationId: conv.id, chat, embed: fakeEmbed });
    expect(r).toMatchObject({ status: "replied", reply: HANDOVER_FALLBACK, handedOver: true });
    expect((await db.conversation.findUniqueOrThrow({ where: { id: conv.id } })).state).toBe("HUMAN_PENDING");
  });
});

describe("textArg", () => {
  it("unwraps the shapes models send", () => {
    expect(textArg("services")).toBe("services");
    expect(textArg({ query: "services" })).toBe("services");
    expect(textArg({ query: { query: "services" } })).toBe("services");
    expect(textArg(["ai", "agents"])).toBe("ai agents");
    expect(textArg(null)).toBe("");
    expect(textArg("   ")).toBe("");
  });
});
