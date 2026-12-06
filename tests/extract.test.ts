import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { MAX_INPUT_CHARS, extractFile } from "../lib/extract";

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

describe("attach header accounting (BriefReadyApp attach)", () => {
  // Mirrors components/BriefReadyApp.tsx attach(): the header is built first and
  // subtracted from the room, so header + truncated text never exceeds the limit.
  it("header plus truncated file stays within MAX_INPUT_CHARS", async () => {
    const text = "y".repeat(5000);
    const name = "big.txt";
    const header = `${text ? "\n\n" : ""}--- Attached: ${name} ---\n`;
    const room = MAX_INPUT_CHARS - text.length - header.length;
    const r = await extractFile(name, strToU8("x".repeat(MAX_INPUT_CHARS)), room);
    expect(r.truncated).toBe(true);
    expect(`${text}${header}${r.text}`.length).toBeLessThanOrEqual(MAX_INPUT_CHARS);
  });
  it("attaching to an empty box adds no leading blank line", async () => {
    const text = "";
    const name = "note.txt";
    const header = `${text ? "\n\n" : ""}--- Attached: ${name} ---\n`;
    const r = await extractFile(name, strToU8("hello"), MAX_INPUT_CHARS - header.length);
    const out = `${text}${header}${r.text}`;
    expect(out.startsWith("\n")).toBe(false);
    expect(out).toBe(`--- Attached: note.txt ---\nhello`);
  });
});

describe("PDF page cap (Dec 2026 review)", () => {
  it("warns when a PDF has more than 30 pages instead of silently dropping them", async () => {
    const { readFileSync } = await import("node:fs");
    const data = new Uint8Array(readFileSync("tests/fixtures/31-pages.pdf"));
    const r = await extractFile("many.pdf", data, MAX_INPUT_CHARS);
    expect(r.pageCapped).toBe(true);
    expect(r.totalPages).toBe(31);
    expect(r.text).toContain("unique item number 30");
    expect(r.text).not.toContain("unique item number 31");
  });
});
