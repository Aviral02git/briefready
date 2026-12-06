/**
 * Client-side text extraction for attached files (PDF, DOCX, TXT/MD).
 * Runs in the browser so the file never leaves the device and the Worker spends no CPU on parsing.
 * Only the extracted text is sent to /api/analyze, where it is treated exactly like pasted text.
 */
export const MAX_INPUT_CHARS = 12000;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_PAGES = 30;

export type Extracted = { name: string; text: string; truncated: boolean; pageCapped: boolean; totalPages: number | null };

function clean(s: string): string {
  return s.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

export async function extractPdf(data: Uint8Array): Promise<{ text: string; totalPages: number }> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(data);
  const pages = Math.min(pdf.numPages, MAX_PDF_PAGES);
  const parts: string[] = [];
  for (let i = 1; i <= pages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    parts.push(content.items.map((it) => ("str" in it ? it.str : "")).join(" "));
  }
  return { text: clean(parts.join("\n\n")), totalPages: pdf.numPages };
}

export async function extractDocx(data: Uint8Array): Promise<string> {
  const { unzipSync, strFromU8 } = await import("fflate");
  const files = unzipSync(data, { filter: (f) => f.name === "word/document.xml" });
  const xml = files["word/document.xml"];
  if (!xml) throw new Error("Not a valid .docx file.");
  const doc = strFromU8(xml)
    .replace(/<w:tab\/>/g, " ")
    .replace(/<w:br\/>|<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  return clean(doc);
}

export async function extractFile(name: string, data: Uint8Array, maxChars: number): Promise<Extracted> {
  if (data.byteLength > MAX_FILE_BYTES) throw new Error("File is over 5 MB.");
  const lower = name.toLowerCase();
  let text: string;
  let totalPages: number | null = null;
  if (lower.endsWith(".pdf")) {
    const r = await extractPdf(data);
    text = r.text;
    totalPages = r.totalPages;
  } else if (lower.endsWith(".docx")) text = await extractDocx(data);
  else if (lower.endsWith(".txt") || lower.endsWith(".md")) text = clean(new TextDecoder().decode(data));
  else throw new Error("Attach a PDF, DOCX, TXT or MD file.");
  if (!text) throw new Error("No readable text found (scanned PDFs are not supported).");
  const truncated = text.length > maxChars;
  const pageCapped = totalPages !== null && totalPages > MAX_PDF_PAGES;
  return { name, text: truncated ? text.slice(0, maxChars) : text, truncated, pageCapped, totalPages };
}
