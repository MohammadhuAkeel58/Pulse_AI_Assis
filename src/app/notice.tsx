// Shows the success or error message passed back in the page address.
export async function Notice({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { msg, err } = await searchParams;
  if (!msg && !err) return null;
  return (
    <div
      className={`mb-6 rounded-lg border px-4 py-3 text-sm ${
        err ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"
      }`}
    >
      {err ?? msg}
    </div>
  );
}
