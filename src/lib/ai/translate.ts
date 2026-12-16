import { CHAT_MODEL, getOpenAI } from "./openai";
import type { Texts } from "../flow";

// Fills empty Sinhala/Tamil texts from the English text. Staff can correct
// the result afterwards. If the AI is unavailable, texts stay as they are
// (customers then see English for those).
export async function fillMissingTranslations(items: Texts[]): Promise<Texts[]> {
  const todo = items.filter((t) => t.en && (!t.si || !t.ta));
  if (todo.length === 0) return items;
  try {
    const res = await getOpenAI().chat.completions.create({
      model: CHAT_MODEL,
      messages: [
        {
          role: "system",
          content:
            "Translate short customer-service texts from English to Sinhala (si) and Tamil (ta) as used in Sri Lanka. " +
            "Keep brand names, product names and technical terms (like 'AI agent', 'website') in English. " +
            'Return only JSON: {"items":[{"si":"...","ta":"..."}]} with one item per input, same order.',
        },
        { role: "user", content: JSON.stringify(todo.map((t) => t.en)) },
      ],
    });
    const raw = res.choices[0]?.message?.content ?? "";
    const json = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)) as { items?: Texts[] };
    const out = json.items ?? [];
    let i = 0;
    return items.map((t) => {
      if (!(t.en && (!t.si || !t.ta))) return t;
      const tr = out[i++] ?? {};
      return { ...t, si: t.si || tr.si?.trim() || "", ta: t.ta || tr.ta?.trim() || "" };
    });
  } catch (err) {
    console.error("Translation skipped:", err instanceof Error ? err.message : err);
    return items;
  }
}
