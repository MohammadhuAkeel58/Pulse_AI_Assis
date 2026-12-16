import mammoth from "mammoth";
import { extractText } from "unpdf";

export const KNOWLEDGE_FILE_TYPES = [".pdf", ".docx", ".txt", ".md", ".csv"];

export class UnsupportedFileError extends Error {}

// Pulls the readable text out of an uploaded file.
// The text is stored as information only; it never becomes instructions for the AI.
export async function extractFileText(fileName: string, data: Uint8Array): Promise<string> {
  const name = fileName.toLowerCase();

  if (name.endsWith(".pdf")) {
    const { text } = await extractText(new Uint8Array(data), { mergePages: true });
    const clean = text.replace(/[ \t]+/g, " ").trim();
    if (clean.length < 30) {
      throw new UnsupportedFileError(
        `"${fileName}" has no readable text. It is probably a scanned picture; scanned PDFs are not supported yet.`,
      );
    }
    return clean;
  }

  if (name.endsWith(".docx")) {
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(data) });
    return value.trim();
  }

  if (name.endsWith(".doc")) {
    throw new UnsupportedFileError(`"${fileName}" is an old Word file. Open it in Word and save as .docx first.`);
  }

  if (KNOWLEDGE_FILE_TYPES.some((ext) => name.endsWith(ext))) {
    return new TextDecoder("utf-8").decode(data).replace(/^﻿/, "").trim();
  }

  throw new UnsupportedFileError(
    `"${fileName}" is not supported. Use ${KNOWLEDGE_FILE_TYPES.join(", ")}.`,
  );
}
