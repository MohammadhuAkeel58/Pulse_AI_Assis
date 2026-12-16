import { getTestChat } from "../actions";
import { TestChat } from "./test-chat";

export default async function TestChatPage() {
  const initial = await getTestChat();
  return (
    <div className="max-w-3xl">
      <h1 className="mb-2 text-2xl font-semibold">Test chat</h1>
      <p className="mb-6 text-sm text-slate-600">
        Talk to the AI as if you were a customer. Try English, Sinhala, Tamil, or Singlish/Tanglish. Ask for a
        discount or a person to see the human handover.
      </p>
      <TestChat initial={initial} />
    </div>
  );
}
