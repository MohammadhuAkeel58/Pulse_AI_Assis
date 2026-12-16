import { db } from "@/lib/db";
import { getCurrentBusiness } from "@/lib/business";
import { addKnowledgeFiles, addKnowledgeText, addKnowledgeUrl, deleteKnowledge } from "../actions";
import { Notice } from "../notice";
import { SubmitButton } from "../submit-button";

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const b = await getCurrentBusiness();
  const docs = await db.knowledgeDoc.findMany({
    where: { businessId: b.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, title: true, source: true, createdAt: true, content: true, _count: { select: { chunks: true } } },
  });

  return (
    <div className="max-w-5xl">
      <h1 className="mb-2 text-2xl font-semibold">Knowledge</h1>
      <p className="mb-6 text-sm text-slate-600">
        FAQs, delivery and return rules, warranty, opening hours, company info. The AI answers only from what is here.
        (Prices and stock come from Products, not from here.)
      </p>
      <Notice searchParams={searchParams} />

      <form action={addKnowledgeFiles} className="card mb-6 space-y-3">
        <h2 className="font-semibold">Upload files</h2>
        <p className="text-sm text-slate-600">
          PDF, Word (.docx), text (.txt, .md) or .csv. Up to 10 files at once, 24 MB in total. Scanned PDFs (pictures
          of pages) have no text and cannot be read yet.
        </p>
        <input type="file" name="files" multiple accept=".pdf,.docx,.txt,.md,.csv" className="block text-sm" />
        <SubmitButton>Upload</SubmitButton>
      </form>

      <div className="mb-8 grid gap-6 md:grid-cols-2">
        <form action={addKnowledgeText} className="card space-y-3">
          <h2 className="font-semibold">Add text</h2>
          <input name="title" placeholder="Title, e.g. Delivery FAQ" required />
          <textarea
            name="content"
            rows={8}
            required
            placeholder={"Q: Do you deliver outside Colombo?\nA: Yes, island-wide in 3–5 working days..."}
          />
          <SubmitButton>Save text</SubmitButton>
        </form>

        <form action={addKnowledgeUrl} className="card space-y-3">
          <h2 className="font-semibold">Add a web page</h2>
          <p className="text-sm text-slate-600">Paste a link to one page of your website. Its text is copied in.</p>
          <input name="url" type="url" placeholder="https://www.example.com/faq" required />
          <SubmitButton>Add page</SubmitButton>
        </form>
      </div>

      <div className="space-y-3">
        {docs.length === 0 && <div className="card text-center text-sm text-slate-500">No knowledge yet.</div>}
        {docs.map((d) => (
          <div key={d.id} className="card flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="font-medium">{d.title}</div>
              <div className="text-xs text-slate-500">
                {d.source === "manual" ? "Typed in" : d.source.startsWith("file: ") ? "Uploaded file" : d.source} · {d._count.chunks} pieces ·{" "}
                {d.createdAt.toLocaleDateString()}
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-slate-600">{d.content}</p>
            </div>
            <form action={deleteKnowledge}>
              <input type="hidden" name="id" value={d.id} />
              <button className="text-xs text-red-600 hover:underline">Delete</button>
            </form>
          </div>
        ))}
      </div>
    </div>
  );
}
