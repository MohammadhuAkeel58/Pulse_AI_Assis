import { afterAll, describe, expect, it } from "vitest";
import { db, fakeEmbed, makeBusiness } from "./helpers";
import { respondToCustomer } from "@/lib/respond";
import { getOrCreateConversation, saveCustomerMessage } from "@/lib/conversations";
import { ensureDefaultQuestions, LANGUAGE_MENU, matchOption, parseLanguage } from "@/lib/flow";
import type { ChatFn } from "@/lib/ai/agent";

const created: string[] = [];
let aiCalls = 0;
const fakeChat: ChatFn = async () => {
  aiCalls++;
  return { id: "x", object: "chat.completion", created: 0, model: "fake", choices: [{ index: 0, finish_reason: "stop", logprobs: null, message: { role: "assistant", content: "AI answer", refusal: null } }] };
};

async function newChat(opts: { flowEnabled?: boolean } = {}) {
  const biz = await makeBusiness("Flow");
  created.push(biz.id);
  if (opts.flowEnabled === false) await db.business.update({ where: { id: biz.id }, data: { flowEnabled: false } });
  const conv = await getOrCreateConversation(db, biz.id, "WHATSAPP", "94770000001");
  const say = async (text: string) => {
    await saveCustomerMessage(db, biz.id, conv.id, text);
    return respondToCustomer({ db, businessId: biz.id, conversationId: conv.id, text, chat: fakeChat, embed: fakeEmbed });
  };
  return { biz, conv, say };
}

const reply = (r: Awaited<ReturnType<Awaited<ReturnType<typeof newChat>>["say"]>>) =>
  r.status === "replied" ? r.reply : `(skipped: ${r.reason})`;

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

describe("pre-built questions", () => {
  it("asks for the language first, then each question, then thanks and hands over", async () => {
    aiCalls = 0;
    const { biz, conv, say } = await newChat();

    expect(reply(await say("hi"))).toBe(LANGUAGE_MENU);
    expect(reply(await say("hmm?"))).toBe(LANGUAGE_MENU); // not a language: ask again
    expect(reply(await say("2"))).toBe("ඔබේ නම කුමක්ද?"); // Sinhala chosen
    expect(reply(await say("Nimal"))).toContain("1. AI support agent");
    expect(reply(await say("1"))).toContain("දුරකථන");
    expect(reply(await say("0771234567"))).toContain("1. උදේ");
    const last = await say("හවස");
    expect(last).toMatchObject({ status: "replied", by: "questions", handedOver: true });
    expect(reply(last)).toContain("ස්තූතියි");

    const lead = await db.lead.findFirstOrThrow({ where: { businessId: biz.id } });
    expect(lead.language).toBe("si");
    expect(lead.answers).toEqual([
      { question: "What is your name?", answer: "Nimal" },
      { question: "Which service are you interested in?", answer: "AI support agent" },
      { question: "What is the best phone number to contact you?", answer: "0771234567" },
      { question: "When is the best time to contact you?", answer: "Evening" },
    ]);
    const after = await db.conversation.findUniqueOrThrow({ where: { id: conv.id } });
    expect(after.state).toBe("HUMAN_PENDING");
    expect(after.flowStage).toBe("DONE");

    // Staff now has the chat: nothing more is sent, and the AI was never used.
    expect(await say("hello?")).toEqual({ status: "skipped", reason: "human_mode" });
    expect(aiCalls).toBe(0);
  });

  it("goes straight to the AI when questions are switched off", async () => {
    aiCalls = 0;
    const { say } = await newChat({ flowEnabled: false });
    expect(await say("hi")).toMatchObject({ status: "replied", by: "ai", reply: "AI answer" });
    expect(aiCalls).toBe(1);
  });

  it("uses the AI after a staff member hands the chat back", async () => {
    aiCalls = 0;
    const { conv, say } = await newChat();
    for (const t of ["hi", "1", "Kamal", "2", "077", "1"]) await say(t);
    await db.conversation.update({ where: { id: conv.id }, data: { state: "AI_ACTIVE" } });
    expect(await say("how long does setup take?")).toMatchObject({ by: "ai" });
  });

  it("keeps each business's questions and leads separate", async () => {
    const a = await newChat();
    const b = await newChat();
    await ensureDefaultQuestions(db, a.biz.id);
    await db.flowQuestion.updateMany({ where: { businessId: a.biz.id, position: 0 }, data: { text: { en: "Alpha question?" } } });
    await a.say("hi");
    await b.say("hi");
    expect(reply(await a.say("1"))).toBe("Alpha question?");
    expect(reply(await b.say("1"))).toBe("What is your name?");
  });
});

describe("helpers", () => {
  it("understands language choices", () => {
    expect(parseLanguage("1")).toBe("en");
    expect(parseLanguage(" Sinhala ")).toBe("si");
    expect(parseLanguage("தமிழ்")).toBe("ta");
    expect(parseLanguage("maybe")).toBeNull();
  });

  it("maps option numbers and texts to the English option", () => {
    const options = [{ en: "Morning", si: "උදේ" }, { en: "Evening", si: "හවස" }];
    expect(matchOption("2", options)).toBe("Evening");
    expect(matchOption("උදේ", options)).toBe("Morning");
    expect(matchOption("after 6pm", options)).toBe("after 6pm");
  });
});
