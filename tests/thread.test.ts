import { describe, expect, it } from "vitest";
import { analyze } from "../lib/analyze";
import { applyConflicts, findConflicts } from "../lib/conflicts";
import { attributeItems, parseThread } from "../lib/thread";
import { isVerifiedQuote } from "../lib/quote";
import { readiness } from "../lib/score";

const whatsapp = [
  "[05/12/26, 9:15 PM] Priya: Hi, we need a website for our bakery.",
  "[05/12/26, 9:18 PM] Priya: Budget is Rs 40,000 and we want it by 15 January.",
  "[05/12/26, 9:20 PM] Aviral: Noted. Should it take online payments?",
  "[05/12/26, 9:22 PM] Priya: Yes, we must have online payments. Also a contact form.",
  "[05/12/26, 9:31 PM] Priya: Actually budget is Rs 25,000 now.",
].join("\n");

const names = ["Priya: We need a logo for the cafe.", "", "Aviral: Any deadline?", "", "Priya: By next Friday, and no contact form needed."].join("\n");

const email = [
  "From: Priya Sharma <priya@client.com>",
  "Sent: Friday, 5 December 2026",
  "Subject: Website brief",
  "To: studio@example.com",
  "",
  "We need a 4 page website. Budget is 40,000 rupees.",
  "",
  "From: Aviral <aviral@studio.com>",
  "Subject: Re: Website brief",
  "",
  "Should it have a blog?",
  "",
  "From: Priya Sharma <priya@client.com>",
  "Subject: Re: Website brief",
  "",
  "No blog, and the budget is 60,000 rupees.",
].join("\n");

describe("thread parsing", () => {
  it("splits a WhatsApp export into messages with speakers", () => {
    const t = parseThread(whatsapp);
    expect(t.isThread).toBe(true);
    expect(t.messages).toHaveLength(5);
    expect(t.messages[0].speaker).toBe("Priya");
    expect(t.messages[2].speaker).toBe("Aviral");
    expect(t.speakers).toEqual(["Priya", "Aviral"]);
    expect(t.messages[0].text).toContain("website for our bakery");
  });

  it("splits a Name: thread and keeps body offsets exact", () => {
    const t = parseThread(names);
    expect(t.messages.map((m) => m.speaker)).toEqual(["Priya", "Aviral", "Priya"]);
    for (const m of t.messages) expect(whatsappText(names, m)).toBe(m.text);
  });

  it("reads email From/Subject blocks", () => {
    const t = parseThread(email);
    expect(t.messages).toHaveLength(3);
    expect(t.messages[0].speaker).toBe("Priya Sharma");
    expect(t.messages[1].speaker).toBe("Aviral");
    expect(t.messages[0].text).toContain("4 page website");
    expect(t.messages[0].text).not.toContain("Subject:");
  });

  it("blanks header lines out of the analysed text without moving any offset", () => {
    const t = parseThread(whatsapp);
    expect(t.masked).toHaveLength(whatsapp.length);
    expect(t.masked).not.toContain("Priya:");
    expect(t.masked).not.toContain("9:15 PM");
    expect(t.masked).toContain("website for our bakery");
  });

  it("does not read a message time as the project deadline", () => {
    const t = parseThread(whatsapp);
    const dates = analyze(t.masked).filter((i) => i.category === "timeline" && i.label === "confirmed");
    expect(dates.map((i) => i.quote)).toEqual(["by 15 January"]);
  });

  it("treats a plain request as a single message, not a thread", () => {
    const t = parseThread("Build a modern website quickly");
    expect(t.isThread).toBe(false);
    expect(t.messages).toHaveLength(1);
  });

  it("falls back to paragraphs when there are no headers", () => {
    const t = parseThread("We need a website.\n\nBudget is 40,000 rupees.\n\nThe deadline is 15 January.");
    expect(t.isThread).toBe(true);
    expect(t.messages).toHaveLength(3);
    expect(t.note).toMatch(/split by paragraph/);
  });

  it("attributes every quoted point to the message that stated it", () => {
    const t = parseThread(whatsapp);
    const items = attributeItems(analyze(t.masked), t.messages);
    const budget = items.find((i) => i.category === "budget");
    expect(budget?.quote).toBe("Rs 40,000");
    expect(budget?.message).toBe(2);
    expect(budget?.speaker).toBe("Priya");
    for (const i of items.filter((x) => x.label !== "missing")) {
      expect(isVerifiedQuote(whatsapp, i.quote)).toBe(true);
    }
  });
});

function whatsappText(text: string, m: { start: number; end: number }): string {
  return text.slice(m.start, m.end);
}

describe("changes of mind", () => {
  it("reports a budget restated later, with both quotes and speakers", () => {
    const t = parseThread(whatsapp);
    const conflicts = findConflicts(t.messages);
    const budget = conflicts.find((c) => c.topic === "Budget");
    expect(budget).toBeTruthy();
    expect(budget!.kind).toBe("changed");
    expect(budget!.a.quote).toBe("Rs 40,000");
    expect(budget!.a.message).toBe(2);
    expect(budget!.b.quote).toBe("Rs 25,000");
    expect(budget!.b.message).toBe(5);
    expect(budget!.b.speaker).toBe("Priya");
  });

  it("does not report anything when the thread agrees with itself", () => {
    const t = parseThread(["Priya: Budget is Rs 40,000.", "", "Aviral: Understood, 40,000 it is."].join("\n"));
    expect(findConflicts(t.messages)).toEqual([]);
  });

  it("reports a feature asked for and later ruled out", () => {
    const t = parseThread(
      ["Priya: The site must have a contact form.", "", "Aviral: Noted.", "", "Priya: Actually no contact form, keep it simple."].join("\n"),
    );
    const c = findConflicts(t.messages);
    expect(c.some((x) => x.kind === "contradiction" && /contact form/i.test(x.b.quote))).toBe(true);
  });

  it("reopens the earlier point so the review cannot show both as settled", () => {
    const t = parseThread(whatsapp);
    const conflicts = findConflicts(t.messages);
    const items = applyConflicts(attributeItems(analyze(t.masked), t.messages), conflicts);
    const budget = items.find((i) => i.category === "budget" && /40,000/.test(i.quote ?? ""));
    expect(budget?.label).toBe("unclear");
    expect(budget?.question).toContain("Which one is final");
    expect(budget?.note).toContain("25,000");
    const newer = items.find((i) => i.category === "budget" && /25,000/.test(i.quote ?? ""));
    expect(newer?.label).toBe("confirmed");
    const plain = readiness(analyze(t.masked));
    expect(readiness(items).percent).toBeLessThanOrEqual(plain.percent);
  });

  it("keeps email thread contradictions attributed to the right person", () => {
    const t = parseThread(email);
    const conflicts = findConflicts(t.messages);
    const budget = conflicts.find((c) => c.topic === "Budget");
    expect(budget?.a.speaker).toBe("Priya Sharma");
    expect(budget?.b.message).toBe(3);
    expect(conflicts.some((c) => c.kind === "contradiction" && /blog/i.test(c.b.quote))).toBe(true);
  });
});
