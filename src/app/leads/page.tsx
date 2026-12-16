import Link from "next/link";
import { db } from "@/lib/db";
import { getCurrentBusiness } from "@/lib/business";
import { LANG_NAMES, type Lang } from "@/lib/flow";
import { setLeadStatus } from "../actions";

export default async function LeadsPage() {
  const b = await getCurrentBusiness();
  const leads = await db.lead.findMany({ where: { businessId: b.id }, orderBy: { createdAt: "desc" }, take: 200 });

  return (
    <div className="max-w-4xl">
      <h1 className="mb-2 text-2xl font-semibold">Leads</h1>
      <p className="mb-6 text-sm text-slate-600">
        Customers who answered the pre-built questions. Contact them, then mark them as contacted.
      </p>
      <div className="space-y-3">
        {leads.length === 0 && <div className="card text-center text-sm text-slate-500">No leads yet.</div>}
        {leads.map((l) => (
          <div key={l.id} className="card">
            <div className="mb-3 flex items-center justify-between gap-4">
              <div className="text-sm text-slate-500">
                {l.createdAt.toLocaleString()} · {l.channel.toLowerCase()} · {LANG_NAMES[l.language as Lang] ?? l.language}
                {l.channel !== "TEST" && <> · {l.customerId}</>} ·{" "}
                <Link href={`/inbox/${l.conversationId}`} className="underline">Open chat</Link>
              </div>
              <form action={setLeadStatus} className="flex items-center gap-2">
                <input type="hidden" name="id" value={l.id} />
                <input type="hidden" name="status" value={l.status === "NEW" ? "CONTACTED" : "NEW"} />
                <span className={`rounded-full px-2 py-0.5 text-xs ${l.status === "NEW" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                  {l.status === "NEW" ? "New" : "Contacted"}
                </span>
                <button className="text-xs text-slate-600 underline">
                  {l.status === "NEW" ? "Mark contacted" : "Mark new"}
                </button>
              </form>
            </div>
            <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-4 gap-y-1 text-sm">
              {(l.answers as { question: string; answer: string }[]).map((a, i) => (
                <div key={i} className="contents">
                  <dt className="text-slate-500">{a.question}</dt>
                  <dd className="font-medium">{a.answer}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </div>
  );
}
