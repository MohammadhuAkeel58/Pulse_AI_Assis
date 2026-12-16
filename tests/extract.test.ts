import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { extractFileText, UnsupportedFileError } from "@/lib/extract";

const fixture = (name: string) => new Uint8Array(readFileSync(path.join(import.meta.dirname, "fixtures", name)));

describe("extractFileText", () => {
  it("reads text from a PDF", async () => {
    expect(await extractFileText("Returns.PDF", fixture("returns.pdf"))).toContain("Returns are accepted within 14 days");
  });

  it("reads text from a Word .docx file", async () => {
    expect(await extractFileText("warranty.docx", fixture("warranty.docx"))).toContain("1 year warranty");
  });

  it("reads plain text and Sinhala/Tamil characters", async () => {
    const text = "Delivery: ඉක්මනින් / விரைவில்";
    expect(await extractFileText("faq.txt", new TextEncoder().encode(text))).toBe(text);
  });

  it("explains unsupported files instead of failing silently", async () => {
    await expect(extractFileText("old.doc", new Uint8Array([1]))).rejects.toThrow(/save as .docx/);
    await expect(extractFileText("photo.jpg", new Uint8Array([1]))).rejects.toBeInstanceOf(UnsupportedFileError);
  });
});
