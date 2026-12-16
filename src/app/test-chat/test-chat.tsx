"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  resetTestChat,
  returnTestChatToAi,
  sendTestMessage,
  type TestChatState,
} from "../actions";

const STATE_LABEL: Record<TestChatState["state"], { text: string; color: string }> = {
  AI_ACTIVE: { text: "AI is answering", color: "bg-emerald-100 text-emerald-800" },
  HUMAN_PENDING: { text: "Waiting for a human", color: "bg-amber-100 text-amber-800" },
  HUMAN_ACTIVE: { text: "Human is answering", color: "bg-sky-100 text-sky-800" },
};

export function TestChat({ initial }: { initial: TestChatState }) {
  const [chat, setChat] = useState(initial);
  const [draft, setDraft] = useState("");
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat, pendingText]);

  function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    setPendingText(text);
    startTransition(async () => {
      try {
        setChat(await sendTestMessage(text));
      } catch {
        setChat((c) => ({ ...c, error: "Could not reach the server. Is it still running?" }));
      } finally {
        setPendingText(null);
      }
    });
  }

  const run = (fn: () => Promise<TestChatState>) => startTransition(async () => setChat(await fn()));
  const label = STATE_LABEL[chat.state];

  return (
    <div className="card flex h-[70vh] flex-col p-0">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${label.color}`}>{label.text}</span>
        <div className="flex gap-2">
          {chat.state !== "AI_ACTIVE" && (
            <button onClick={() => run(returnTestChatToAi)} disabled={busy} className="btn py-1 text-xs">
              Return chat to AI
            </button>
          )}
          <button
            onClick={() => run(resetTestChat)}
            disabled={busy}
            className="rounded-md border border-slate-300 px-3 py-1 text-xs hover:bg-slate-100"
          >
            New chat
          </button>
        </div>
      </div>

      {chat.handoverReason && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
          Handed over: {chat.handoverReason}
        </div>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
        {chat.messages.length === 0 && !pendingText && (
          <p className="pt-10 text-center text-sm text-slate-400">Say hi to start.</p>
        )}
        {chat.messages.map((m) => (
          <Bubble key={m.id} mine={m.sender === "CUSTOMER"} who={m.sender} text={m.text} />
        ))}
        {pendingText && <Bubble mine who="CUSTOMER" text={pendingText} />}
        {busy && pendingText && <div className="text-xs text-slate-400">AI is typing…</div>}
        <div ref={bottom} />
      </div>

      {chat.error && (
        <div className="border-t border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">{chat.error}</div>
      )}

      <form onSubmit={send} className="flex gap-2 border-t border-slate-200 p-3">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type a message as a customer…"
          autoFocus
        />
        <button className="btn" disabled={busy || !draft.trim()}>Send</button>
      </form>
    </div>
  );
}

function Bubble({ mine, who, text }: { mine: boolean; who: string; text: string }) {
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[75%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm ${
          mine ? "bg-emerald-600 text-white" : "border border-slate-200 bg-white"
        }`}
      >
        {!mine && <div className="mb-0.5 text-[10px] font-medium uppercase text-slate-400">{who === "AI" ? "AI" : who.toLowerCase()}</div>}
        {text}
      </div>
    </div>
  );
}
