import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { randomUUID } from "node:crypto";
import { db } from "./helpers";
import { parseWhatsAppWebhook } from "@/channels/whatsapp";
import { isFromMeta, MetaSendError, verifyChallenge } from "@/channels/meta";
import { ingestMetaWebhook } from "@/server/ingest";
import { handleIncoming, handleSend, UNSUPPORTED_TEXT, type Sender } from "@/jobs/handlers";
import { LANGUAGE_MENU } from "@/lib/flow";

const PHONE_ID = "PNID-" + randomUUID();
const SLUG = "wa-test-" + randomUUID();
let businessId = "";

function payload(messages: object[], phoneId = PHONE_ID) {
  return {
    object: "whatsapp_business_account",
    entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: phoneId }, contacts: [{ wa_id: "94771234567", profile: { name: "Nimal" } }], messages } }] }],
  };
}
const textMsg = (id: string, body: string) => ({ id, from: "94771234567", timestamp: "1797300000", type: "text", text: { body } });

beforeAll(async () => {
  process.env.WHATSAPP_PHONE_NUMBER_ID = PHONE_ID;
  process.env.DEFAULT_BUSINESS_SLUG = SLUG;
  businessId = (await db.business.create({ data: { slug: SLUG, name: "WA Test" } })).id;
});

afterAll(async () => {
  await db.business.deleteMany({ where: { slug: SLUG } });
  await db.$disconnect();
});

describe("reading WhatsApp webhooks", () => {
  it("reads text, button replies and marks photos as unsupported", () => {
    const msgs = parseWhatsAppWebhook(
      payload([
        textMsg("w1", "hi"),
        { id: "w2", from: "94771234567", type: "interactive", interactive: { button_reply: { title: "Yes" } } },
        { id: "w3", from: "94771234567", type: "image", image: { id: "x" } },
      ]),
    );
    expect(msgs.map((m) => [m.externalId, m.text, m.kind])).toEqual([
      ["w1", "hi", "text"],
      ["w2", "Yes", "text"],
      ["w3", "", "unsupported"],
    ]);
    expect(msgs[0].customerName).toBe("Nimal");
  });

  it("ignores delivery receipts and other objects", () => {
    expect(parseWhatsAppWebhook({ object: "whatsapp_business_account", entry: [{ changes: [{ value: { metadata: { phone_number_id: "1" }, statuses: [{}] } }] }] })).toEqual([]);
    expect(parseWhatsAppWebhook({ object: "page", entry: [] })).toEqual([]);
  });

  it("checks Meta's signature and verify token", () => {
    const body = Buffer.from('{"a":1}');
    const sig = "sha256=" + crypto.createHmac("sha256", "secret").update(body).digest("hex");
    expect(isFromMeta(body, sig, "secret")).toBe(true);
    expect(isFromMeta(body, sig, "other")).toBe(false);
    expect(isFromMeta(body, undefined, "secret")).toBe(false);
    const ok = new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "tok", "hub.challenge": "42" });
    expect(verifyChallenge(ok, "tok")).toBe("42");
    expect(verifyChallenge(ok, "nope")).toBeNull();
  });
});

describe("WhatsApp message to reply", () => {
  it("saves once, answers once, sends once", async () => {
    const queued: string[] = [];
    const enqueue = async (id: string) => void queued.push(id);

    expect(await ingestMetaWebhook(db, payload([textMsg("dup-1", "hi")]), enqueue)).toMatchObject({ saved: 1 });
    // Meta sends the same message again: skipped.
    expect(await ingestMetaWebhook(db, payload([textMsg("dup-1", "hi")]), enqueue)).toMatchObject({ saved: 0, duplicates: 1 });
    // A different phone number ID is not ours: ignored.
    expect(await ingestMetaWebhook(db, payload([textMsg("x", "hi")], "someone-else"), enqueue)).toMatchObject({ ignored: 1 });
    expect(queued).toHaveLength(1);

    const first = await handleIncoming(db, queued[0]);
    expect(first.replyMessageId).toBeTruthy();
    expect(await handleIncoming(db, queued[0])).toEqual({}); // retry of the same job: no second answer

    const reply = await db.message.findUniqueOrThrow({ where: { id: first.replyMessageId! } });
    expect(reply.text).toBe(LANGUAGE_MENU);
    expect(reply.delivery).toBe("PENDING");

    const sent: string[] = [];
    const fakeSend: Sender = async (channel, to, text) => {
      sent.push(`${channel}:${to}:${text.slice(0, 10)}`);
      return "wamid.out-1";
    };
    const now = new Date();
    expect(await handleSend(db, reply.id, fakeSend, now)).toBe("sent");
    expect(await handleSend(db, reply.id, fakeSend, now)).toBe("skipped"); // never twice
    expect(sent).toEqual([`WHATSAPP:94771234567:${LANGUAGE_MENU.slice(0, 10)}`]);
    expect((await db.message.findUniqueOrThrow({ where: { id: reply.id } })).delivery).toBe("SENT");
  });

  it("replies politely to photos and voice notes", async () => {
    const queued: string[] = [];
    await ingestMetaWebhook(db, payload([{ id: "img-1", from: "94771234567", type: "image" }]), async (id) => void queued.push(id));
    expect((await db.message.findUniqueOrThrow({ where: { id: queued[0] } })).text).toBe(UNSUPPORTED_TEXT);
    const r = await handleIncoming(db, queued[0]);
    expect((await db.message.findUniqueOrThrow({ where: { id: r.replyMessageId! } })).text).toContain("only read text");
  });

  it("does not answer while a human has the chat", async () => {
    const queued: string[] = [];
    await db.conversation.updateMany({ where: { businessId }, data: { state: "HUMAN_ACTIVE" } });
    await ingestMetaWebhook(db, payload([textMsg("human-1", "hello?")]), async (id) => void queued.push(id));
    expect(await handleIncoming(db, queued[0])).toEqual({});
    await db.conversation.updateMany({ where: { businessId }, data: { state: "AI_ACTIVE" } });
  });
});

describe("sending failures", () => {
  async function pendingReply(lastCustomerMessageAt: Date) {
    const conv = await db.conversation.create({
      data: { businessId, channel: "WHATSAPP", customerId: randomUUID(), lastCustomerMessageAt },
    });
    return db.message.create({ data: { businessId, conversationId: conv.id, sender: "AI", text: "hello", delivery: "PENDING" } });
  }

  it("retries temporary problems and keeps the reply pending", async () => {
    const msg = await pendingReply(new Date());
    const flaky: Sender = async () => {
      throw new MetaSendError("Meta error 503", true);
    };
    await expect(handleSend(db, msg.id, flaky)).rejects.toThrow("503");
    expect((await db.message.findUniqueOrThrow({ where: { id: msg.id } })).delivery).toBe("PENDING");
  });

  it("gives up on permanent problems like a bad token", async () => {
    const msg = await pendingReply(new Date());
    const broken: Sender = async () => {
      throw new MetaSendError("Meta error 401: token expired", false);
    };
    expect(await handleSend(db, msg.id, broken)).toBe("failed");
    const after = await db.message.findUniqueOrThrow({ where: { id: msg.id } });
    expect(after.delivery).toBe("FAILED");
    expect(after.deliveryError).toContain("token expired");
  });

  it("does not send outside the 24-hour window", async () => {
    const msg = await pendingReply(new Date(Date.now() - 25 * 60 * 60 * 1000));
    let called = false;
    expect(await handleSend(db, msg.id, async () => ((called = true), "x"))).toBe("failed");
    expect(called).toBe(false);
  });
});
