import Link from "next/link";
import type { ConversationState, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentBusiness } from "@/lib/business";
import { AutoRefresh } from "../auto-refresh";
import { CHANNEL_LABEL, STATE_BADGE, timeAgo } from "./ui";

const FILTERS: { key: string; label: string; states?: ConversationState[] }[] = [
  { key: "human", label: "Needs a person", states: ["HUMAN_PENDING"] },
  { key: "staff", label: "Staff answering", states: ["HUMAN_ACTIVE"] },
  { key: "ai", label: "AI answering", states: ["AI_ACTIVE"] },
  { key: "all", label: "All" },
];

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const b = await getCurrentBusiness();
  const { filter = "all" } = await searchParams;
  const active = FILTERS.find((f) => f.key === filter) ?? FILTERS[3];

  const where: Prisma.ConversationWhereInput = { businessId: b.id, ...(active.states ? { state: { in: active.states } } : {}) };
  const [conversations, counts] = await Promise.all([
    db.conversation.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: 100,
      include: { messages: { orderBy: { createdAt: "desc" }, take: 1, select: { text: true, sender: true, createdAt: true } } },
    }),
    db.conversation.groupBy({ by: ["state"], where: { businessId: b.id }, _count: true }),
  ]);
  const count = (s: ConversationState) => counts.find((c) => c.state === s)?._count ?? 0;

  return (
    <div className="max-w-4xl">
      <AutoRefresh />
      <h1 className="mb-6 text-2xl font-semibold">Inbox</h1>
      <div className="mb-4 flex gap-2">
        {FILTERS.map((f) => {
          const n = f.states ? f.states.reduce((s, st) => s + count(st), 0) : null;
          return (
            <Link
              key={f.key}
              href={`/inbox?filter=${f.key}`}
              className={`rounded-full border px-3 py-1 text-sm ${f.key === active.key ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white hover:bg-slate-100"}`}
            >
              {f.label}
              {n !== null && <span className="ml-1 opacity-70">({n})</span>}
            </Link>
          );
        })}
      </div>

      <div className="card divide-y divide-slate-100 p-0">
        {conversations.length === 0 && <div className="p-8 text-center text-sm text-slate-500">No chats here.</div>}
        {conversations.map((c) => {
          const last = c.messages[0];
          const badge = STATE_BADGE[c.state];
          return (
            <Link key={c.id} href={`/inbox/${c.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{c.customerName || c.customerId}</span>
                  <span className="text-xs text-slate-400">{CHANNEL_LABEL[c.channel]}</span>
                </div>
                <div className="truncate text-sm text-slate-500">
                  {last ? `${last.sender === "CUSTOMER" ? "" : last.sender === "STAFF" ? "You: " : "Bot: "}${last.text.replace(/\n+/g, " ")}` : "No messages"}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className={`rounded-full px-2 py-0.5 text-xs ${badge.className}`}>{badge.text}</span>
                <span className="text-xs text-slate-400">{timeAgo(c.updatedAt)}</span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
