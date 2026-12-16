import { getCurrentBusiness } from "@/lib/business";
import { saveSettings } from "../actions";
import { Notice } from "../notice";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const b = await getCurrentBusiness();
  return (
    <div className="max-w-3xl">
      <h1 className="mb-6 text-2xl font-semibold">AI settings</h1>
      <Notice searchParams={searchParams} />
      <form action={saveSettings} className="card space-y-6">
        <label className="flex items-center gap-3">
          <input type="checkbox" name="aiEnabled" defaultChecked={b.aiEnabled} className="h-4 w-4" />
          <span>
            <span className="font-medium">AI replies are on</span>
            <span className="block text-sm text-slate-500">Untick to stop all AI replies on every channel.</span>
          </span>
        </label>

        <div>
          <label className="mb-1 block font-medium" htmlFor="handoverTopics">Always send to a human</label>
          <p className="mb-2 text-sm text-slate-500">Topics, separated by commas. The AI hands these over without answering.</p>
          <input id="handoverTopics" name="handoverTopics" defaultValue={b.handoverTopics} />
        </div>

        <div>
          <label className="mb-1 block font-medium" htmlFor="aiInstructions">Extra instructions for the AI</label>
          <p className="mb-2 text-sm text-slate-500">
            Tone, greeting, opening hours, things to mention. These cannot override the safety rules
            (no guessing prices, hand over when unsure).
          </p>
          <textarea
            id="aiInstructions"
            name="aiInstructions"
            rows={6}
            defaultValue={b.aiInstructions}
            placeholder="Be warm and polite. Our shop is open 9am–6pm, Monday to Saturday."
          />
        </div>

        <button className="btn">Save settings</button>
      </form>
    </div>
  );
}
