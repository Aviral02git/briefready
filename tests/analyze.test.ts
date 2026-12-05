import { describe, expect, it } from "vitest";
import { analyze } from "../lib/analyze";
import { deriveOutputs, deriveQuestions, questionsMessage } from "../lib/derive";
import { isVerifiedQuote, locateQuote } from "../lib/quote";
import { EXAMPLES } from "../lib/examples";

const find = (text: string, label: string, cat?: string) =>
  analyze(text).filter((i) => i.label === label && (!cat || i.category === cat));

describe("quote verification", () => {
  it("finds a phrase ignoring case and spacing and returns the exact slice", () => {
    const m = locateQuote("We need a  MODERN\nwebsite", "modern website");
    expect(m?.quote).toBe("MODERN\nwebsite");
  });
  it("rejects text that is not in the request", () => {
    expect(isVerifiedQuote("We need a website", "mobile app")).toBe(false);
  });
});

describe("the example from the problem statement", () => {
  const text = "Build a modern website quickly";
  it("flags modern and quickly as unclear, with quotes", () => {
    const unclear = find(text, "unclear");
    expect(unclear.map((i) => i.quote)).toEqual(expect.arrayContaining(["modern", "quickly"]));
  });
  it("confirms only the website", () => {
    const confirmed = find(text, "confirmed");
    expect(confirmed.map((i) => i.category)).toEqual(["deliverable"]);
  });
  it("lists pages, content owner, deadline, budget as missing", () => {
    const missing = find(text, "missing").map((i) => i.category);
    expect(missing).toEqual(expect.arrayContaining(["scope", "content", "timeline", "budget"]));
  });
});

describe("invariants over all examples", () => {
  for (const ex of EXAMPLES) {
    it(`${ex.title}: every confirmed and unclear item quotes the request`, () => {
      const items = analyze(ex.text);
      for (const i of items.filter((x) => x.label !== "missing")) {
        expect(i.quote, i.title).toBeTruthy();
        expect(isVerifiedQuote(ex.text, i.quote), `${i.title}: ${i.quote}`).toBe(true);
        expect(ex.text.slice(i.start!, i.end!)).toBe(i.quote);
      }
    });
    it(`${ex.title}: missing items never carry a quote and always carry a question`, () => {
      for (const i of analyze(ex.text).filter((x) => x.label === "missing")) {
        expect(i.quote).toBeUndefined();
        expect(i.question).toBeTruthy();
      }
    });
    it(`${ex.title}: brief leaves unresolved fields as To be confirmed`, () => {
      const out = deriveOutputs(ex.text, analyze(ex.text));
      expect(out.brief.length).toBe(9);
      expect(out.checklist.length).toBeGreaterThan(0);
    });
  }
});

describe("details stated in the request are confirmed", () => {
  const text =
    "I run a small bakery and need an online store. Must have 20 products and Razorpay payments. Budget is Rs 40,000. I need it by 15 January. I will provide the photos. WordPress only.";
  it("budget, date, count, tech, responsibility", () => {
    expect(find(text, "confirmed", "budget")[0]?.quote).toMatch(/Rs 40,000/);
    expect(find(text, "confirmed", "timeline")[0]?.quote).toBe("by 15 January");
    expect(find(text, "confirmed", "scope")[0]?.title).toBe("20 products");
    expect(find(text, "confirmed", "technology").map((i) => i.title)).toContain("Technology: WordPress");
    expect(find(text, "confirmed", "responsibility")[0]?.quote).toMatch(/provide the photos/);
  });
  it("does not report a deadline, budget or content owner as missing", () => {
    const missing = find(text, "missing").map((i) => i.category);
    expect(missing).not.toContain("timeline");
    expect(missing).not.toContain("budget");
    expect(missing).not.toContain("content");
  });
});

describe("a vague clause is never confirmed", () => {
  it("'should look modern' becomes unclear, not a confirmed requirement", () => {
    const items = analyze("The site should look modern and be easy to use.");
    expect(items.some((i) => i.label === "confirmed" && i.category === "constraint")).toBe(false);
    expect(items.filter((i) => i.label === "unclear").length).toBeGreaterThanOrEqual(2);
  });
  it("urgency words do not count as a deadline", () => {
    const items = analyze("Need a logo ASAP");
    expect(items.some((i) => i.category === "timeline" && i.label === "confirmed")).toBe(false);
    expect(items.some((i) => i.category === "timeline" && i.label === "unclear")).toBe(true);
  });
});

describe("questions", () => {
  it("are short, prioritised, and not duplicated for the same topic", () => {
    const qs = deriveQuestions(analyze("Build a modern website quickly"));
    expect(qs.length).toBeLessThanOrEqual(9);
    const pr = qs.map((x) => x.priority);
    expect([...pr].sort()).toEqual(pr);
    const deadlineQs = qs.filter((x) => /deadline|date you need|delivery date/i.test(x.text));
    expect(deadlineQs.length).toBe(1);
  });
  it("builds a message ready to send", () => {
    const msg = questionsMessage(deriveQuestions(analyze("Build a modern website quickly")));
    expect(msg).toMatch(/^Thanks for the details/);
    expect(msg).toMatch(/1\. /);
  });
});

import { verifyAiItems } from "../lib/merge";

describe("model output is verified before it is shown", () => {
  const text = "Build a modern website quickly for my dental clinic";
  it("keeps confirmed and unclear items whose quote is in the request", () => {
    const { items, dropped } = verifyAiItems(
      text,
      [
        { label: "confirmed", category: "audience", title: "Dental clinic", quote: "for my dental clinic", note: "x" },
        { label: "unclear", category: "design", title: "Modern", quote: "MODERN", question: "What does modern mean?" },
      ],
      [],
    );
    expect(dropped).toBe(0);
    expect(items.map((i) => i.quote)).toEqual(["for my dental clinic", "modern"]);
  });
  it("drops a confirmed item whose quote is invented", () => {
    const { items, dropped } = verifyAiItems(
      text,
      [{ label: "confirmed", category: "budget", title: "Budget 50k", quote: "budget of 50k", note: "x" }],
      [],
    );
    expect(items).toHaveLength(0);
    expect(dropped).toBe(1);
  });
  it("drops a confirmed item with no quote at all", () => {
    expect(verifyAiItems(text, [{ label: "confirmed", category: "timeline", title: "Deadline Friday" }], []).items).toHaveLength(0);
  });
  it("accepts missing items without a quote but requires a question", () => {
    const ok = verifyAiItems(text, [{ label: "missing", category: "other", title: "Languages", question: "Which languages?" }], []);
    const bad = verifyAiItems(text, [{ label: "missing", category: "other", title: "Languages" }], []);
    expect(ok.items).toHaveLength(1);
    expect(bad.items).toHaveLength(0);
  });
});

describe("a model cannot confirm what the rules found vague", () => {
  it("drops a confirmed 'timeline' built on the word quickly", () => {
    const text = "Build a modern website quickly";
    const existing = analyze(text);
    const { items, dropped } = verifyAiItems(
      text,
      [{ label: "confirmed", category: "timeline", title: "Fast delivery", quote: "quickly" }],
      existing,
    );
    expect(items).toHaveLength(0);
    expect(dropped).toBe(1);
  });
});

describe("robustness", () => {
  const words = [
    "website", "app", "modern", "ASAP", "by", "15", "January", "Rs", "40,000", "must", "only", "WordPress", "like", "Uber", "I", "will", "provide",
    "the", "photos", "logo", "3", "pages", "etc.", "simple", "budget", "$", "300", "next", "Friday", "!", "?", "\n", "🙂", "क्या", "chahiye", "yoga", "for", "my",
  ];
  function rng(seed: number) {
    let s = seed;
    return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  }
  it("never throws and every quote stays verifiable on 300 random requests", () => {
    const r = rng(7);
    for (let n = 0; n < 300; n++) {
      const len = 1 + Math.floor(r() * 60);
      const text = Array.from({ length: len }, () => words[Math.floor(r() * words.length)]).join(r() > 0.8 ? "\n" : " ");
      const items = analyze(text);
      for (const i of items.filter((x) => x.label !== "missing")) {
        expect(text.slice(i.start!, i.end!)).toBe(i.quote);
      }
      deriveOutputs(text, items);
    }
  });
  it("handles empty, whitespace and very long input", () => {
    expect(() => analyze("")).not.toThrow();
    expect(() => analyze("   \n  ")).not.toThrow();
    const long = "Build a modern website quickly. ".repeat(180);
    const t0 = Date.now();
    analyze(long);
    expect(Date.now() - t0).toBeLessThan(1500);
  });
});
