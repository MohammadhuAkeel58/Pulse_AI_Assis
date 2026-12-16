import Papa from "papaparse";

export type ImportedProduct = {
  sku: string | null;
  name: string;
  description: string;
  category: string;
  price: number;
  currency: string;
  stock: number;
};

// Accepted column names (lower case) for each field.
const COLUMNS: Record<keyof ImportedProduct, string[]> = {
  sku: ["sku", "code", "item code", "product code", "id"],
  name: ["name", "product", "product name", "item", "item name", "title"],
  description: ["description", "details", "desc"],
  category: ["category", "type", "group"],
  price: ["price", "unit price", "selling price", "amount"],
  currency: ["currency"],
  stock: ["stock", "qty", "quantity", "in stock", "stock qty", "available"],
};

function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const cleaned = v.replace(/[^0-9.\-]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

const text = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());

// Turns spreadsheet rows (first row = headings) into products.
// Rows with a missing name, price or stock are reported, never guessed.
export function rowsToProducts(rows: unknown[][]): {
  products: ImportedProduct[];
  errors: string[];
} {
  const errors: string[] = [];
  if (rows.length === 0) return { products: [], errors: ["The file is empty."] };

  const headers = rows[0].map((h) => text(h).toLowerCase());
  const col = {} as Record<keyof ImportedProduct, number>;
  for (const key of Object.keys(COLUMNS) as (keyof ImportedProduct)[]) {
    col[key] = headers.findIndex((h) => COLUMNS[key].includes(h));
  }
  const missing = (["name", "price", "stock"] as const).filter((k) => col[k] === -1);
  if (missing.length) {
    return {
      products: [],
      errors: [`Missing column(s): ${missing.join(", ")}. The first row must contain headings.`],
    };
  }

  const products: ImportedProduct[] = [];
  rows.slice(1).forEach((row, i) => {
    const line = i + 2;
    const get = (k: keyof ImportedProduct) => (col[k] === -1 ? undefined : row[col[k]]);
    if (row.every((c) => text(c) === "")) return; // blank line
    const name = text(get("name"));
    const price = toNumber(get("price"));
    const stock = toNumber(get("stock"));
    if (!name) return void errors.push(`Row ${line}: no product name.`);
    if (price === null || price < 0) return void errors.push(`Row ${line} (${name}): price is missing or not a number.`);
    if (stock === null) return void errors.push(`Row ${line} (${name}): stock is missing or not a number.`);
    products.push({
      sku: text(get("sku")) || null,
      name,
      description: text(get("description")),
      category: text(get("category")),
      price: Math.round(price * 100) / 100,
      currency: text(get("currency")).toUpperCase() || "LKR",
      stock: Math.max(0, Math.trunc(stock)),
    });
  });
  return { products, errors };
}

export function parseCsv(csv: string) {
  const parsed = Papa.parse<string[]>(csv.replace(/^﻿/, ""), { skipEmptyLines: true });
  return rowsToProducts(parsed.data);
}
