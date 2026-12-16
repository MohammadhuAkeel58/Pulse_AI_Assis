import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentBusiness } from "@/lib/business";
import { windowOpen } from "@/lib/inbox";
import { handChatBackToAi, sendStaffReply, takeOverChat } from "../../actions";
import { AutoRefresh } from "../../auto-refresh";
import { Notice } from "../../notice";
import { SubmitButton } from "../../submit-button";
import { CHANNEL_LABEL, STATE_BADGE } from "../ui";

const DELIVERY_LABEL: Record<string, string> = {
  PENDING: "sending…",
  SENT: "sent ✓",
  FAILED: "not delivered",
};

export default async function ConversationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const b = await getCurrentBusiness();
  const { id } = await params;
  const conv = await db.conversation.findFirst({
    where: { id, businessId: b.id },
    include: {
      messages: { orderBy: { createdAt: "asc" }, take: 300 },
      leads: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!conv) notFound();

  const badge = STATE_BADGE[conv.state];
  const canReply = conv.channel === "TEST" || windowOpen(conv.lastCustomerMessageAt);
  const lead = conv.leads[0];

  return (
    <div className="grid max-w-6xl gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <AutoRefresh />
      <div className="min-w-0">
        <Link href="/inbox" className="text-sm text-slate-500 hover:underline">← Inbox</Link>
        <div className="mb-4 mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{conv.customerName || conv.customerId}</h1>
            <div className="text-sm text-slate-500">
              {CHANNEL_LABEL[conv.channel]}
              {conv.channel !== "TEST" && <> · {conv.customerId}</>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-xs font-medium ${badge.className}`}>{badge.text}</span>
            {conv.state !== "HUMAN_ACTIVE" && (
              <form action={takeOverChat}>
                <input type="hidden" name="conversationId" value={conv.id} />
                <button className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100">Take over</button>
              </form>
            )}
            {conv.state !== "AI_ACTIVE" && (
              <form action={handChatBackToAi}>
                <input type="hidden" name="conversationId" value={conv.id} />
                <button className="btn py-1.5">Return to AI</button>
              </form>
            )}
          </div>
        </div>
        <Notice searchParams={searchParams} />

        {conv.handoverReason && conv.state === "HUMAN_PENDING" && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Waiting for a person: {conv.handoverReason}
          </div>
        )}

        {/* Newest at the bottom, and the box starts scrolled to the bottom. */}
        <div className="card mb-4 flex max-h-[60vh] flex-col-reverse gap-3 overflow-y-auto bg-slate-50">
          {conv.messages.length === 0 && <p className="text-center text-sm text-slate-400">No messages yet.</p>}
          {[...conv.messages].reverse().map((m) => {
            const mine = m.sender !== "CUSTOMER";
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[75%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm ${
                    m.sender === "CUSTOMER"
                      ? "border border-slate-200 bg-white"
                      : m.sender === "STAFF"
                        ? "bg-sky-600 text-white"
                        : "bg-emerald-600 text-white"
                  }`}
                >
                  {m.text}
                  <div className={`mt-1 text-[10px] ${mine ? "text-white/70" : "text-slate-400"}`}>
                    {m.sender === "STAFF" ? "Staff" : m.sender === "AI" ? "Bot" : "Customer"} ·{" "}
                    {m.createdAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    {DELIVERY_LABEL[m.delivery] && <> · {DELIVERY_LABEL[m.delivery]}</>}
                    {m.delivery === "FAILED" && m.deliveryError && <> ({m.deliveryError})</>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {canReply ? (
          <form action={sendStaffReply} key={conv.messages.length} className="flex gap-2">
            <input type="hidden" name="conversationId" value={conv.id} />
            <textarea name="text" rows={2} required placeholder="Write a reply. Sending it means a person takes over from the AI." />
            <SubmitButton>Send</SubmitButton>
          </form>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
            The customer&apos;s last message was more than 24 hours ago, so Meta (WhatsApp/Messenger) does not allow a normal reply.
            Call them instead, or wait for them to write again.
          </div>
        )}
      </div>

      <aside className="space-y-4">
        <div className="card text-sm">
          <h2 className="mb-2 font-semibold">How this works</h2>
          <ul className="list-disc space-y-1 pl-4 text-slate-600">
            <li><b>Take over</b>: the AI stops answering this customer.</li>
            <li>Sending a reply also takes over.</li>
            <li><b>Return to AI</b>: the AI answers their next message.</li>
          </ul>
        </div>
        {lead && (
          <div className="card text-sm">
            <h2 className="mb-2 font-semibold">Answers to your questions</h2>
            <dl className="space-y-2">
              {(lead.answers as { question: string; answer: string }[]).map((a, i) => (
                <div key={i}>
                  <dt className="text-slate-500">{a.question}</dt>
                  <dd className="font-medium">{a.answer}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </aside>
    </div>
  );
}
