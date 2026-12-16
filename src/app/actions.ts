"use server";

// Everything the dashboard can change. There is no login yet, so the
// dashboard must only run on this Mac (never expose port 3001 publicly).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { readSheet } from "read-excel-file/node";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentBusiness } from "@/lib/business";
import { parseCsv, rowsToProducts, type ImportedProduct } from "@/lib/import";
import { addDocument, fetchPageText } from "@/lib/knowledge";
import { extractFileText, UnsupportedFileError } from "@/lib/extract";
import { openaiEmbedder, MissingKeyError } from "@/lib/ai/openai";
import { replyToConversation } from "@/lib/ai/agent";
import { getOrCreateConversation, returnToAi, saveCustomerMessage } from "@/lib/conversations";

const back = (path: string, msg: string, isError = false): never =>
  redirect(`${path}?${isError ? "err" : "msg"}=${encodeURIComponent(msg)}`);

const errorText = (err: unknown) =>
  err instanceof MissingKeyError ? err.message : err instanceof Error ? err.message : "Something went wrong.";

// ---------- AI switch and settings ----------

export async function toggleAi() {
  const b = await getCurrentBusiness();
  await db.business.update({ where: { id: b.id }, data: { aiEnabled: !b.aiEnabled } });
  revalidatePath("/", "layout");
}

const SettingsSchema = z.object({
  handoverTopics: z.string().max(1000),
  aiInstructions: z.string().max(4000),
});

export async function saveSettings(formData: FormData) {
  const b = await getCurrentBusiness();
  const parsed = SettingsSchema.safeParse({
    handoverTopics: formData.get("handoverTopics") ?? "",
    aiInstructions: formData.get("aiInstructions") ?? "",
  });
  if (!parsed.success) back("/settings", "Text is too long.", true);
  await db.business.update({
    where: { id: b.id },
    data: { ...parsed.data!, aiEnabled: formData.get("aiEnabled") === "on" },
  });
  revalidatePath("/", "layout");
  back("/settings", "Settings saved.");
}

// ---------- Products ----------

const ProductSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(300),
  sku: z.string().trim().max(100),
  category: z.string().trim().max(200),
  description: z.string().trim().max(2000),
  price: z.coerce.number().min(0, "Price must be 0 or more"),
  currency: z.string().trim().max(10),
  stock: z.coerce.number().int("Stock must be a whole number"),
});

async function upsertProducts(businessId: string, items: ImportedProduct[]) {
  let created = 0;
  let updated = 0;
  await db.$transaction(async (tx) => {
    for (const p of items) {
      const existing = p.sku
        ? await tx.product.findFirst({ where: { businessId, sku: p.sku } })
        : await tx.product.findFirst({ where: { businessId, name: { equals: p.name, mode: "insensitive" } } });
      if (existing) {
        await tx.product.updateMany({ where: { id: existing.id, businessId }, data: p });
        updated++;
      } else {
        await tx.product.create({ data: { ...p, businessId } });
        created++;
      }
    }
  });
  return { created, updated };
}

export async function addProduct(formData: FormData) {
  const b = await getCurrentBusiness();
  const parsed = ProductSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) back("/products", parsed.error!.issues[0].message, true);
  const d = parsed.data!;
  await upsertProducts(b.id, [
    { ...d, sku: d.sku || null, currency: d.currency.toUpperCase() || "LKR", stock: Math.max(0, d.stock) },
  ]);
  revalidatePath("/products");
  back("/products", `Saved "${d.name}".`);
}

export async function importProducts(formData: FormData) {
  const b = await getCurrentBusiness();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) back("/products", "Choose a .csv or .xlsx file first.", true);
  const f = file as File;
  if (f.size > 10 * 1024 * 1024) back("/products", "File is larger than 10 MB.", true);

  const name = f.name.toLowerCase();
  const isCsv = name.endsWith(".csv");
  if (!isCsv && !name.endsWith(".xlsx")) back("/products", "Only .csv and .xlsx files are supported.", true);
  let result;
  try {
    result = isCsv ? parseCsv(await f.text()) : rowsToProducts(await readSheet(Buffer.from(await f.arrayBuffer())));
  } catch {
    return back("/products", "Could not read that file. Is it a real .csv or .xlsx file?", true);
  }
  if (result.products.length === 0) back("/products", result.errors.join(" ") || "No products found.", true);

  const { created, updated } = await upsertProducts(b.id, result.products);
  revalidatePath("/products");
  const skipped = result.errors.length ? ` Skipped ${result.errors.length}: ${result.errors.slice(0, 5).join(" ")}` : "";
  back("/products", `Imported: ${created} new, ${updated} updated.${skipped}`, result.errors.length > 0);
}

export async function deleteProduct(formData: FormData) {
  const b = await getCurrentBusiness();
  await db.product.deleteMany({ where: { id: String(formData.get("id")), businessId: b.id } });
  revalidatePath("/products");
}

// ---------- Knowledge ----------

export async function addKnowledgeText(formData: FormData) {
  const b = await getCurrentBusiness();
  const title = String(formData.get("title") ?? "").trim().slice(0, 300);
  const content = String(formData.get("content") ?? "").trim();
  if (!title || !content) back("/knowledge", "Add a title and some text.", true);
  if (content.length > 200_000) back("/knowledge", "Text is too long (max 200,000 characters).", true);
  let chunks = 0;
  try {
    chunks = (await addDocument(db, openaiEmbedder, b.id, { title, content })).chunks;
  } catch (err) {
    back("/knowledge", errorText(err), true);
  }
  revalidatePath("/knowledge");
  back("/knowledge", `Saved "${title}" (${chunks} pieces).`);
}

export async function addKnowledgeUrl(formData: FormData) {
  const b = await getCurrentBusiness();
  const url = String(formData.get("url") ?? "").trim();
  let saved = "";
  try {
    const page = await fetchPageText(url);
    if (page.text.length < 50) throw new Error("That page has almost no readable text.");
    const r = await addDocument(db, openaiEmbedder, b.id, {
      title: page.title,
      content: page.text.slice(0, 200_000),
      source: url,
    });
    saved = `Saved "${page.title}" (${r.chunks} pieces).`;
  } catch (err) {
    back("/knowledge", errorText(err), true);
  }
  revalidatePath("/knowledge");
  back("/knowledge", saved);
}

const MAX_FILES = 10;
const MAX_TOTAL_BYTES = 24 * 1024 * 1024;

export async function addKnowledgeFiles(formData: FormData) {
  const b = await getCurrentBusiness();
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) back("/knowledge", "Choose one or more files first.", true);
  if (files.length > MAX_FILES) back("/knowledge", `Upload at most ${MAX_FILES} files at a time.`, true);
  if (files.reduce((n, f) => n + f.size, 0) > MAX_TOTAL_BYTES) back("/knowledge", "Files are larger than 24 MB in total.", true);

  const saved: string[] = [];
  const problems: string[] = [];
  for (const f of files) {
    try {
      const text = await extractFileText(f.name, new Uint8Array(await f.arrayBuffer()));
      if (text.length < 30) throw new UnsupportedFileError(`"${f.name}" has almost no text.`);
      const r = await addDocument(db, openaiEmbedder, b.id, {
        title: f.name,
        content: text.slice(0, 500_000),
        source: `file: ${f.name}`,
      });
      saved.push(`${f.name} (${r.chunks} pieces)`);
    } catch (err) {
      problems.push(
        err instanceof UnsupportedFileError || err instanceof MissingKeyError
          ? err.message
          : `"${f.name}" could not be read (${errorText(err).slice(0, 120)}).`,
      );
    }
  }
  revalidatePath("/knowledge");
  const msg = [saved.length ? `Saved: ${saved.join(", ")}.` : "", problems.join(" ")].filter(Boolean).join(" ");
  back("/knowledge", msg, problems.length > 0);
}

export async function deleteKnowledge(formData: FormData) {
  const b = await getCurrentBusiness();
  await db.knowledgeDoc.deleteMany({ where: { id: String(formData.get("id")), businessId: b.id } });
  revalidatePath("/knowledge");
}

// ---------- Test chat ----------

const TEST_CUSTOMER = "dashboard-test";

export type TestChatState = {
  state: "AI_ACTIVE" | "HUMAN_PENDING" | "HUMAN_ACTIVE";
  handoverReason: string | null;
  messages: { id: string; sender: string; text: string }[];
  error?: string;
};

async function loadTestChat(businessId: string): Promise<TestChatState> {
  const c = await getOrCreateConversation(db, businessId, "TEST", TEST_CUSTOMER, "Test chat");
  const messages = await db.message.findMany({
    where: { businessId, conversationId: c.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, sender: true, text: true },
  });
  return { state: c.state, handoverReason: c.handoverReason, messages };
}

export async function getTestChat() {
  const b = await getCurrentBusiness();
  return loadTestChat(b.id);
}

export async function sendTestMessage(text: string): Promise<TestChatState> {
  const b = await getCurrentBusiness();
  const clean = text.trim().slice(0, 2000);
  if (!clean) return loadTestChat(b.id);
  const c = await getOrCreateConversation(db, b.id, "TEST", TEST_CUSTOMER, "Test chat");
  await saveCustomerMessage(db, b.id, c.id, clean);
  let error: string | undefined;
  try {
    const r = await replyToConversation({ db, businessId: b.id, conversationId: c.id });
    if (r.status === "skipped" && r.reason === "ai_off") error = "The AI is switched off, so it did not reply.";
    if (r.status === "skipped" && r.reason === "human_mode") error = "A human has this chat, so the AI did not reply.";
  } catch (err) {
    error = errorText(err);
  }
  return { ...(await loadTestChat(b.id)), error };
}

export async function resetTestChat(): Promise<TestChatState> {
  const b = await getCurrentBusiness();
  await db.conversation.deleteMany({ where: { businessId: b.id, channel: "TEST", customerId: TEST_CUSTOMER } });
  return loadTestChat(b.id);
}

export async function returnTestChatToAi(): Promise<TestChatState> {
  const b = await getCurrentBusiness();
  const c = await getOrCreateConversation(db, b.id, "TEST", TEST_CUSTOMER);
  await returnToAi(db, b.id, c.id);
  return loadTestChat(b.id);
}
