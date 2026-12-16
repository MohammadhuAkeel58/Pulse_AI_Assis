import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentBusiness } from "@/lib/business";
import { hasAiKey } from "@/lib/ai/openai";

export default async function Overview() {
  const b = await getCurrentBusiness();
  const [products, docs] = await Promise.all([
    db.product.count({ where: { businessId: b.id } }),
    db.knowledgeDoc.count({ where: { businessId: b.id } }),
  ]);
  const hasKey = hasAiKey();

  const steps = [
    { done: hasKey, text: "Add your AI key to the AI_API_KEY= line in .env, then restart." },
    { done: products > 0, text: "Add products (or import an Excel/CSV file).", href: "/products" },
    { done: docs > 0, text: "Add knowledge: FAQs, delivery and return rules, website pages.", href: "/knowledge" },
    { done: false, text: "Try the AI in the test chat.", href: "/test-chat" },
  ];

  return (
    <div className="max-w-3xl">
      <h1 className="mb-6 text-2xl font-semibold">Overview</h1>
      <div className="mb-8 grid grid-cols-3 gap-4">
        <Stat label="Products" value={products} />
        <Stat label="Knowledge documents" value={docs} />
        <Stat label="AI replies" value={b.aiEnabled ? "On" : "Off"} />
      </div>
      <div className="card">
        <h2 className="mb-4 font-semibold">Getting started</h2>
        <ol className="space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="flex items-start gap-3 text-sm">
              <span className={`mt-0.5 ${s.done ? "text-emerald-600" : "text-slate-400"}`}>{s.done ? "✓" : "○"}</span>
              {s.href ? <Link href={s.href} className="underline-offset-2 hover:underline">{s.text}</Link> : s.text}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="card">
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}
