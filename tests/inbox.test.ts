import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { db, makeBusiness } from "./helpers";
import { handBackToAi, InboxError, staffReply, takeOver } from "@/lib/inbox";
import { handleSend } from "@/jobs/handlers";
import { respondToCustomer } from "@/lib/respond";

const created: string[] = [];
afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

async function chat(channel: "WHATSAPP" | "TEST", lastCustomerMessageAt: Date | null = new Date()) {
  const b = await makeBusiness("Inbox");
  created.push(b.id);
  const c = await db.conversation.create({
    data: { businessId: b.id, channel, customerId: randomUUID(), state: "HUMAN_PENDING", flowStage: "DONE", lastCustomerMessageAt },
  });
  return { b, c };
}

describe("staff inbox", () => {
  it("a staff reply takes over the chat and is queued for WhatsApp", async () => {
    const { b, c } = await chat("WHATSAPP");
    const r = await staffReply(db, b.id, c.id, "  Hi, this is Nadee from Pulse.  ");
    expect(r.send).toBe(true);
    const msg = await db.message.findUniqueOrThrow({ where: { id: r.messageId } });
    expect(msg).toMatchObject({ sender: "STAFF", text: "Hi, this is Nadee from Pulse.", delivery: "PENDING" });
    expect((await db.conversation.findUniqueOrThrow({ where: { id: c.id } })).state).toBe("HUMAN_ACTIVE");

    // The worker sends staff replies the same way as bot replies.
    const sent: string[] = [];
    expect(await handleSend(db, r.messageId, async (_ch, _to, text) => (sent.push(text), "wamid.s1"))).toBe("sent");
    expect(sent).toEqual(["Hi, this is Nadee from Pulse."]);
  });

  it("the AI stays quiet while staff answer, and answers again after hand-back", async () => {
    const { b, c } = await chat("TEST");
    await takeOver(db, b.id, c.id);
    expect(await respondToCustomer({ db, businessId: b.id, conversationId: c.id, text: "hello" })).toEqual({
      status: "skipped",
      reason: "human_mode",
    });
    await handBackToAi(db, b.id, c.id);
    const after = await db.conversation.findUniqueOrThrow({ where: { id: c.id } });
    expect(after.state).toBe("AI_ACTIVE");
    expect(after.flowStage).toBe("DONE"); // questions are not asked again
  });

  it("refuses WhatsApp replies after 24 hours and empty messages", async () => {
    const { b, c } = await chat("WHATSAPP", new Date(Date.now() - 25 * 3600 * 1000));
    await expect(staffReply(db, b.id, c.id, "hello")).rejects.toBeInstanceOf(InboxError);
    await expect(staffReply(db, b.id, c.id, "   ")).rejects.toThrow("Write a message");
  });

  it("staff cannot reach another business's chat", async () => {
    const { c } = await chat("WHATSAPP");
    const other = await makeBusiness("Other");
    created.push(other.id);
    await expect(staffReply(db, other.id, c.id, "hello")).rejects.toThrow("Chat not found");
    await takeOver(db, other.id, c.id);
    expect((await db.conversation.findUniqueOrThrow({ where: { id: c.id } })).state).toBe("HUMAN_PENDING");
  });
});
