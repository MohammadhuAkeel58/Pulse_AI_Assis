import { db } from "@/lib/db";
import { getCurrentBusiness } from "@/lib/business";
import { DEFAULT_THANK_YOU, ensureDefaultQuestions, LANGUAGE_MENU, pick, type Texts } from "@/lib/flow";
import { addQuestion, deleteQuestion, moveQuestion, saveFlowSettings, updateQuestion } from "../actions";
import { Notice } from "../notice";
import { SubmitButton } from "../submit-button";

export default async function QuestionsPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const b = await getCurrentBusiness();
  await ensureDefaultQuestions(db, b.id);
  const questions = await db.flowQuestion.findMany({ where: { businessId: b.id }, orderBy: { position: "asc" } });
  const thank = (b.flowThankYou ?? {}) as Texts;

  return (
    <div className="max-w-4xl">
      <h1 className="mb-2 text-2xl font-semibold">Pre-built questions</h1>
      <p className="mb-6 text-sm text-slate-600">
        Every new customer first chooses a language, then answers these questions one by one. At the end they get
        the thank-you message, their answers are saved under <b>Leads</b>, and the chat waits for your team (the AI
        stops for that chat).
      </p>
      <Notice searchParams={searchParams} />

      <form action={saveFlowSettings} className="card mb-6 space-y-4">
        <label className="flex items-center gap-3">
          <input type="checkbox" name="flowEnabled" defaultChecked={b.flowEnabled} className="h-4 w-4" />
          <span>
            <span className="font-medium">Ask these questions to every new customer</span>
            <span className="block text-sm text-slate-500">Untick to let the AI chat straight away instead.</span>
          </span>
        </label>
        <div>
          <div className="mb-1 font-medium">First message (always the same)</div>
          <pre className="whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-sm text-slate-700">{LANGUAGE_MENU}</pre>
        </div>
        <div className="grid gap-3">
          <div className="font-medium">Thank-you message at the end</div>
          <input name="thank_en" defaultValue={thank.en ?? ""} placeholder={DEFAULT_THANK_YOU.en} />
          <input name="thank_si" defaultValue={thank.si ?? ""} placeholder={DEFAULT_THANK_YOU.si} />
          <input name="thank_ta" defaultValue={thank.ta ?? ""} placeholder={DEFAULT_THANK_YOU.ta} />
          <p className="text-xs text-slate-500">Leave empty to use the grey text shown.</p>
        </div>
        <button className="btn">Save</button>
      </form>

      <div className="mb-6 space-y-3">
        {questions.length === 0 && (
          <div className="card text-sm text-slate-500">No questions: after choosing a language the customer is thanked straight away.</div>
        )}
        {questions.map((q, i) => (
          <details key={q.id} className="card">
            <summary className="flex cursor-pointer items-center justify-between gap-4">
              <span>
                <span className="mr-2 text-slate-400">{i + 1}.</span>
                <span className="font-medium">{pick(q.text, "en")}</span>
                {(q.options as Texts[]).length > 0 && (
                  <span className="ml-2 text-xs text-slate-500">
                    ({(q.options as Texts[]).map((o) => o.en).join(" / ")})
                  </span>
                )}
              </span>
              <span className="flex shrink-0 gap-2">
                <form action={moveQuestion}>
                  <input type="hidden" name="id" value={q.id} />
                  <input type="hidden" name="dir" value="up" />
                  <button className="rounded border border-slate-300 px-2 text-xs" disabled={i === 0} title="Move up">↑</button>
                </form>
                <form action={moveQuestion}>
                  <input type="hidden" name="id" value={q.id} />
                  <input type="hidden" name="dir" value="down" />
                  <button className="rounded border border-slate-300 px-2 text-xs" disabled={i === questions.length - 1} title="Move down">↓</button>
                </form>
                <form action={deleteQuestion}>
                  <input type="hidden" name="id" value={q.id} />
                  <button className="text-xs text-red-600 hover:underline">Delete</button>
                </form>
              </span>
            </summary>
            <QuestionForm action={updateQuestion} id={q.id} text={q.text as Texts} options={q.options as Texts[]} button="Save question" />
          </details>
        ))}
      </div>

      <div className="card">
        <h2 className="mb-1 font-semibold">Add a question</h2>
        <p className="mb-4 text-sm text-slate-500">
          Write it in English. Empty Sinhala and Tamil boxes are translated automatically; check them afterwards.
        </p>
        <QuestionForm action={addQuestion} text={{}} options={[]} button="Add question" />
      </div>
    </div>
  );
}

function QuestionForm(props: {
  action: (fd: FormData) => Promise<void>;
  id?: string;
  text: Texts;
  options: Texts[];
  button: string;
}) {
  const opt = (l: "en" | "si" | "ta") => props.options.map((o) => o[l] ?? "").join("\n");
  return (
    <form action={props.action} className="mt-4 grid gap-3">
      {props.id && <input type="hidden" name="id" value={props.id} />}
      <div className="grid gap-2 md:grid-cols-3">
        <label className="text-xs text-slate-500">English *<input name="text_en" defaultValue={props.text.en ?? ""} required /></label>
        <label className="text-xs text-slate-500">සිංහල<input name="text_si" defaultValue={props.text.si ?? ""} /></label>
        <label className="text-xs text-slate-500">தமிழ்<input name="text_ta" defaultValue={props.text.ta ?? ""} /></label>
      </div>
      <div className="grid gap-2 md:grid-cols-3">
        <label className="text-xs text-slate-500">
          Options in English, one per line (leave empty for a typed answer)
          <textarea name="options_en" rows={4} defaultValue={opt("en")} />
        </label>
        <label className="text-xs text-slate-500">සිංහල options (same order)<textarea name="options_si" rows={4} defaultValue={opt("si")} /></label>
        <label className="text-xs text-slate-500">தமிழ் options (same order)<textarea name="options_ta" rows={4} defaultValue={opt("ta")} /></label>
      </div>
      <div><SubmitButton>{props.button}</SubmitButton></div>
    </form>
  );
}
