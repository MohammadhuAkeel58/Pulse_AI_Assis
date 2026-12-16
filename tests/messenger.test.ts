import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "./helpers";
import { parseMessengerWebhook, splitText } from "@/channels/messenger";
import { ingestMetaWebhook } from "@/server/ingest";
import { handleIncoming, handleSend, type Sender } from "@/jobs/handlers";
import { LANGUAGE_MENU } from "@/lib/flow";

const PAGE_ID = "PAGE-" + randomUUID();
const SLUG = "ms-test-" + randomUUID();

const payload = (events: object[], pageId = PAGE_ID) => ({
  object: "page",
  entry: [{ id: pageId, time: 1, messaging: events }],
});
const msg = (mid: string, text: string, extra: object = {}) => ({
  sender: { id: "PSID-1" },
  recipient: { id: PAGE_ID },
  timestamp: 1797300000000,
  message: { mid, text, ...extra },
});

beforeAll(async () => {
  process.env.MESSENGER_PAGE_ID = PAGE_ID;
  process.env.DEFAULT_BUSINESS_SLUG = SLUG;
  await db.business.create({ data: { slug: SLUG, name: "MS Test" } });
});
afterAll(async () => {
  await db.business.deleteMany({ where: { slug: SLUG } });
  await db.$disconnect();
});

describe("reading Messenger webhooks", () => {
  it("reads texts and button taps, skips echoes and receipts", () => {
    const out = parseMessengerWebhook(
      payload([
        msg("m1", "hello"),
        msg("m2", "copy of our own reply", { is_echo: true }),
        { sender: { id: "PSID-1" }, recipient: { id: PAGE_ID }, postback: { mid: "m3", title: "Get Started" } },
        { sender: { id: "PSID-1" }, recipient: { id: PAGE_ID }, delivery: { mids: ["x"] } },
        { sender: { id: "PSID-1" }, recipient: { id: PAGE_ID }, message: { mid: "m4", attachments: [{}] } },
      ]),
    );
    expect(out.map((m) => [m.externalId, m.text, m.kind])).toEqual([
      ["m1", "hello", "text"],
      ["m3", "Get Started", "text"],
      ["m4", "", "unsupported"],
    ]);
    expect(out[0]).toMatchObject({ channel: "MESSENGER", accountId: PAGE_ID, customerId: "PSID-1" });
  });

  it("ignores WhatsApp payloads and splits long replies", () => {
    expect(parseMessengerWebhook({ object: "whatsapp_business_account", entry: [] })).toEqual([]);
    const parts = splitText("word ".repeat(1000), 2000);
    expect(parts.length).toBe(3);
    expect(parts.every((p) => p.length <= 2000)).toBe(true);
  });
});

describe("Messenger message to reply", () => {
  it("answers with the language menu once and sends it once", async () => {
    const queued: string[] = [];
    const enqueue = async (id: string) => void queued.push(id);
    await ingestMetaWebhook(db, payload([msg("dup-m", "hi")]), enqueue);
    expect(await ingestMetaWebhook(db, payload([msg("dup-m", "hi")]), enqueue)).toMatchObject({ duplicates: 1 });
    expect(await ingestMetaWebhook(db, payload([{ ...msg("x", "hi"), recipient: { id: "other-page" } }], "other-page"), enqueue)).toMatchObject({ saved: 0 });
    expect(queued).toHaveLength(1);

    const { replyMessageId } = await handleIncoming(db, queued[0]);
    const reply = await db.message.findUniqueOrThrow({ where: { id: replyMessageId! } });
    expect(reply.text).toBe(LANGUAGE_MENU);

    const sent: string[] = [];
    const fake: Sender = async (channel, to) => (sent.push(`${channel}:${to}`), "mid.out");
    expect(await handleSend(db, reply.id, fake)).toBe("sent");
    expect(await handleSend(db, reply.id, fake)).toBe("skipped");
    expect(sent).toEqual(["MESSENGER:PSID-1"]);
  });
});
