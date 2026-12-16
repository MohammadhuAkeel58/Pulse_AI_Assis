import type { PrismaClient } from "@prisma/client";

export type ProductHit = {
  name: string;
  sku: string | null;
  category: string;
  description: string;
  price: string;
  currency: string;
  stock: number;
  inStock: boolean;
};

// Words that carry no meaning for a product search.
const STOP_WORDS = new Set([
  "the", "a", "an", "is", "are", "do", "you", "have", "any", "price", "of",
  "for", "how", "much", "what", "in", "stock", "available", "and", "or",
]);

export function searchTerms(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^\p{L}\p{N}-]+/u)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w))
    .slice(0, 8);
}

// Exact database search. Price and stock come only from here.
export async function searchProducts(
  db: PrismaClient,
  businessId: string,
  query: string,
  limit = 8,
): Promise<ProductHit[]> {
  const terms = searchTerms(query);
  if (terms.length === 0) return [];

  const rows = await db.product.findMany({
    where: {
      businessId,
      OR: terms.flatMap((t) => [
        { name: { contains: t, mode: "insensitive" as const } },
        { sku: { equals: t, mode: "insensitive" as const } },
        { category: { contains: t, mode: "insensitive" as const } },
        { description: { contains: t, mode: "insensitive" as const } },
      ]),
    },
    take: 50,
  });

  // Rank: more matching words in the name first.
  const score = (name: string, sku: string | null) =>
    terms.reduce(
      (s, t) => s + (name.toLowerCase().includes(t) ? 2 : 0) + (sku?.toLowerCase() === t ? 3 : 0),
      0,
    );

  return rows
    .sort((a, b) => score(b.name, b.sku) - score(a.name, a.sku))
    .slice(0, limit)
    .map((p) => ({
      name: p.name,
      sku: p.sku,
      category: p.category,
      description: p.description,
      price: p.price.toFixed(2),
      currency: p.currency,
      stock: p.stock,
      inStock: p.stock > 0,
    }));
}
