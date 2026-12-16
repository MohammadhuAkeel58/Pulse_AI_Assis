import { describe, expect, it } from "vitest";
import { parseCsv, rowsToProducts } from "@/lib/import";
import { chunkText } from "@/lib/knowledge";

describe("product import", () => {
  it("reads a CSV with different heading names", () => {
    const { products, errors } = parseCsv(
      "Product Name,SKU,Unit Price,Qty,Category\nBlue Kettle,K-1,\"2,500.00\",12,Kitchen\nRed Mug,M-2,450,0,\n",
    );
    expect(errors).toEqual([]);
    expect(products).toEqual([
      { sku: "K-1", name: "Blue Kettle", description: "", category: "Kitchen", price: 2500, currency: "LKR", stock: 12 },
      { sku: "M-2", name: "Red Mug", description: "", category: "", price: 450, currency: "LKR", stock: 0 },
    ]);
  });

  it("reports bad rows instead of guessing", () => {
    const { products, errors } = rowsToProducts([
      ["name", "price", "stock"],
      ["Good", 100, 5],
      ["No price", "", 5],
      ["", 10, 1],
      ["No stock", 10, "n/a"],
    ]);
    expect(products.map((p) => p.name)).toEqual(["Good"]);
    expect(errors).toHaveLength(3);
  });

  it("needs name, price and stock columns", () => {
    const { products, errors } = parseCsv("title,cost\nA,1\n");
    expect(products).toEqual([]);
    expect(errors[0]).toMatch(/price, stock/);
  });
});

describe("chunkText", () => {
  it("keeps short text as one piece", () => {
    expect(chunkText("Hello there")).toEqual(["Hello there"]);
  });

  it("splits long text into overlapping pieces that cover everything", () => {
    const text = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} is here.`).join(" ");
    const chunks = chunkText(text, 300, 50);
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.every((c) => c.length <= 300)).toBe(true);
    expect(chunks.at(-1)).toContain("Sentence number 59");
  });
});
