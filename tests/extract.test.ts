import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { extractFile } from "../lib/extract";

function docx(body: string): Uint8Array {
  const xml = `<w:document><w:body>${body}</w:body></w:document>`;
  return zipSync({ "word/document.xml": strToU8(xml) });
}

describe("extractFile", () => {
  it("reads paragraphs from a docx", async () => {
    const d = docx("<w:p><w:r><w:t>Budget is 20k &amp; fixed.</w:t></w:r></w:p><w:p><w:r><w:t>Launch in March.</w:t></w:r></w:p>");
    const r = await extractFile("a.docx", d, 1000);
    expect(r.text).toBe("Budget is 20k & fixed.\nLaunch in March.");
    expect(r.truncated).toBe(false);
  });
  it("truncates long text and says so", async () => {
    const r = await extractFile("a.txt", strToU8("x".repeat(50)), 20);
    expect(r.text.length).toBe(20);
    expect(r.truncated).toBe(true);
  });
  it("rejects unsupported types, empty files and oversize files", async () => {
    await expect(extractFile("a.exe", strToU8("hi"), 100)).rejects.toThrow(/PDF, DOCX/);
    await expect(extractFile("a.txt", strToU8("   "), 100)).rejects.toThrow(/No readable text/);
    await expect(extractFile("a.txt", new Uint8Array(5 * 1024 * 1024 + 1), 100)).rejects.toThrow(/5 MB/);
  });
  it("rejects a docx without document.xml", async () => {
    await expect(extractFile("a.docx", zipSync({ "x.txt": strToU8("hi") }), 100)).rejects.toThrow(/valid .docx/);
  });
});
