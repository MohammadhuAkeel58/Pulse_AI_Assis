import { db } from "@/lib/db";
import { getCurrentBusiness } from "@/lib/business";
import { addProduct, deleteProduct, importProducts } from "../actions";
import { Notice } from "../notice";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; err?: string }>;
}) {
  const b = await getCurrentBusiness();
  const products = await db.product.findMany({ where: { businessId: b.id }, orderBy: { name: "asc" } });

  return (
    <div className="max-w-5xl">
      <h1 className="mb-2 text-2xl font-semibold">Products</h1>
      <p className="mb-6 text-sm text-slate-600">
        The AI takes prices and stock only from this list. It never guesses them.
      </p>
      <Notice searchParams={searchParams} />

      <div className="mb-8 grid gap-6 md:grid-cols-2">
        <form action={importProducts} className="card space-y-3">
          <h2 className="font-semibold">Import Excel or CSV</h2>
          <p className="text-sm text-slate-600">
            First row = headings. Needed: <b>name</b>, <b>price</b>, <b>stock</b>. Optional: sku, category,
            description, currency (default LKR). Rows with the same sku (or name) are updated.
          </p>
          <input type="file" name="file" accept=".csv,.xlsx" className="block text-sm" />
          <button className="btn">Import</button>
        </form>

        <form action={addProduct} className="card grid grid-cols-2 gap-3">
          <h2 className="col-span-2 font-semibold">Add one product</h2>
          <input name="name" placeholder="Name *" required className="col-span-2" />
          <input name="price" placeholder="Price *" type="number" step="0.01" min="0" required />
          <input name="stock" placeholder="Stock *" type="number" step="1" min="0" required />
          <input name="sku" placeholder="SKU / code" />
          <input name="currency" placeholder="Currency (LKR)" />
          <input name="category" placeholder="Category" className="col-span-2" />
          <textarea name="description" placeholder="Description" rows={2} className="col-span-2" />
          <button className="btn col-span-2">Save product</button>
        </form>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">SKU</th>
              <th className="px-4 py-2">Category</th>
              <th className="px-4 py-2 text-right">Price</th>
              <th className="px-4 py-2 text-right">Stock</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {products.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">No products yet.</td>
              </tr>
            )}
            {products.map((p) => (
              <tr key={p.id} className="border-b border-slate-100 last:border-0">
                <td className="px-4 py-2">
                  <div className="font-medium">{p.name}</div>
                  {p.description && <div className="text-xs text-slate-500">{p.description}</div>}
                </td>
                <td className="px-4 py-2 text-slate-600">{p.sku}</td>
                <td className="px-4 py-2 text-slate-600">{p.category}</td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {p.currency} {Number(p.price).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </td>
                <td className={`px-4 py-2 text-right tabular-nums ${p.stock === 0 ? "text-red-600" : ""}`}>{p.stock}</td>
                <td className="px-4 py-2 text-right">
                  <form action={deleteProduct}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className="text-xs text-red-600 hover:underline">Delete</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
