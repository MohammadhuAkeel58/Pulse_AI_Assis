import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, fakeEmbed, makeBusiness } from "./helpers";
import { searchProducts } from "@/lib/products";
import { addDocument, searchKnowledge } from "@/lib/knowledge";
import { getOrCreateConversation, saveCustomerMessage } from "@/lib/conversations";

// Two businesses with look-alike data. Nothing from one may ever leak to the other.
let a: { id: string };
let b: { id: string };

beforeAll(async () => {
  a = await makeBusiness("Alpha");
  b = await makeBusiness("Beta");
  await db.product.createMany({
    data: [
      { businessId: a.id, sku: "K1", name: "Blue Kettle", price: 2500, stock: 3 },
      { businessId: b.id, sku: "K1", name: "Blue Kettle", price: 9999, stock: 0 },
    ],
  });
  await addDocument(db, fakeEmbed, a.id, { title: "Alpha delivery", content: "Alpha delivers island wide in 3 days." });
  await addDocument(db, fakeEmbed, b.id, { title: "Beta delivery", content: "Beta delivers island wide in 9 days." });
});

afterAll(async () => {
  await db.business.deleteMany({ where: { id: { in: [a.id, b.id] } } });
  await db.$disconnect();
});

describe("data separation between businesses", () => {
  it("product search only returns the asking business's products", async () => {
    const hitsA = await searchProducts(db, a.id, "blue kettle");
    const hitsB = await searchProducts(db, b.id, "blue kettle");
    expect(hitsA).toHaveLength(1);
    expect(hitsA[0].price).toBe("2500.00");
    expect(hitsB).toHaveLength(1);
    expect(hitsB[0].price).toBe("9999.00");
  });

  it("knowledge search only returns the asking business's documents", async () => {
    const hits = await searchKnowledge(db, fakeEmbed, a.id, "how long does delivery take island wide", 10, 0);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.title === "Alpha delivery")).toBe(true);
  });

  it("the same customer id makes separate conversations per business", async () => {
    const ca = await getOrCreateConversation(db, a.id, "WHATSAPP", "94770000000");
    const cb = await getOrCreateConversation(db, b.id, "WHATSAPP", "94770000000");
    expect(ca.id).not.toBe(cb.id);
  });
});

describe("duplicate messages", () => {
  it("saves the same channel message only once", async () => {
    const c = await getOrCreateConversation(db, a.id, "WHATSAPP", "94771111111");
    const first = await saveCustomerMessage(db, a.id, c.id, "hi", "wamid.123");
    const again = await saveCustomerMessage(db, a.id, c.id, "hi", "wamid.123");
    expect(first).not.toBeNull();
    expect(again).toBeNull();
    expect(await db.message.count({ where: { conversationId: c.id } })).toBe(1);
  });
});
