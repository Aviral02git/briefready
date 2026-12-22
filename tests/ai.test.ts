import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyze } from "../lib/analyze";
import { sameTopic, verifyAiItems } from "../lib/merge";

const TEXT = "We need a website for our bakery. Budget is Rs 40,000.";

const modelItem = (over: Record<string, unknown> = {}) => ({
  label: "confirmed",
  category: "budget",
  title: "Budget Rs 40,000",
  quote: "Budget is Rs 40,000",
  note: "An amount was stated.",
  priority: 1,
  ...over,
});

describe("model output that fills the gaps", () => {
  it("keeps an absence in a decision area that is only partly settled", () => {
    // The rules confirm the budget but say nothing about who pays when.
    const existing = analyze(TEXT);
    const { items } = verifyAiItems(TEXT, [modelItem({ label: "missing", category: "budget", title: "Payment schedule", quote: undefined, question: "When is each payment due?" })], existing);
    expect(items).toHaveLength(1);
    expect(items[0].category).toBe("budget");
    expect(items[0].label).toBe("missing");
  });

  it("still drops an absence the rules already raised in that area", () => {
    const existing = analyze("We need a website for our bakery.");
    expect(existing.some((i) => i.category === "budget" && i.label === "missing")).toBe(true);
    const { items } = verifyAiItems(
      "We need a website for our bakery.",
      [modelItem({ label: "missing", category: "budget", title: "No budget given", quote: undefined, question: "What is the budget?" })],
      existing,
    );
    expect(items).toHaveLength(0);
  });

  it("drops an absence that restates a point already on the review", () => {
    const existing = analyze(TEXT);
    const { items } = verifyAiItems(
      TEXT,
      [modelItem({ label: "missing", category: "budget", title: "Budget amount", quote: undefined, question: "What is the budget?" })],
      existing,
    );
    expect(items).toHaveLength(0);
  });

  it("keeps a confirmed point the rules never quoted", () => {
    const text = "We are a Marathi-first coaching institute. The new site must show 40 courses.";
    const { items } = verifyAiItems(text, [modelItem({ label: "confirmed", category: "audience", title: "Marathi-first institute", quote: "Marathi-first coaching institute", note: "Audience context." })], analyze(text));
    expect(items).toHaveLength(1);
    expect(items[0].quote).toBe("Marathi-first coaching institute");
  });

  it("still drops an invented quote", () => {
    const { items, dropped } = verifyAiItems(TEXT, [modelItem({ quote: "Budget is Rs 90,000" })], analyze(TEXT));
    expect(items).toHaveLength(0);
    expect(dropped).toBe(1);
  });
});

describe("sameTopic", () => {
  it("treats two wordings of one decision as the same topic", () => {
    expect(sameTopic("Budget: Rs 40,000", "Budget amount")).toBe(true);
    expect(sameTopic("No deadline", "Deadline date")).toBe(true);
  });
  it("keeps different decisions apart", () => {
    expect(sameTopic("Payment schedule", "Budget: Rs 40,000")).toBe(false);
    expect(sameTopic("Hosting and upkeep", "Revision rounds")).toBe(false);
  });
});

/** A point the rules do not already raise, so the provider's answer survives the checks. */
const NEW_POINT = { label: "missing", category: "quality", title: "Quality standards", note: "Nothing says what a good result looks like.", question: "What does a good result look like to you?", priority: 2 };

describe("provider fallback", () => {
  const answer = (content: unknown, status = 200) =>
    new Response(JSON.stringify(status === 200 ? { choices: [{ message: { content: JSON.stringify(content) } }] } : { error: "nope" }), { status });

  beforeEach(() => {
    vi.resetModules();
    process.env.GROQ_API_KEY = "test-groq";
    process.env.MISTRAL_API_KEY = "test-mistral";
    delete process.env.BRIEFREADY_MODEL;
  });

  it("returns the points from the provider that answers", async () => {
    const calls: string[] = [];
    global.fetch = vi.fn(async (url: unknown, init: { body?: string }) => {
      const body = JSON.parse(init.body ?? "{}");
      calls.push(`${String(url)}|${body.model}`);
      return answer({ items: [NEW_POINT] });
    }) as unknown as typeof fetch;
    const { aiReview } = await import("../lib/ai");
    const res = await aiReview(TEXT, analyze(TEXT));
    expect(res.ok).toBe(true);
    expect(res.items.length).toBe(1);
    expect(calls.length).toBe(1);
  });

  it("moves to the second provider when the first is out of budget, and stops calling it", async () => {
    const calls: string[] = [];
    global.fetch = vi.fn(async (url: unknown, init: { body?: string }) => {
      const body = JSON.parse(init.body ?? "{}");
      calls.push(`${String(url)}|${body.model}`);
      if (String(url).includes("groq")) return answer({ error: "no budget" }, 402);
      return answer({ items: [NEW_POINT] });
    }) as unknown as typeof fetch;
    const { aiReview } = await import("../lib/ai");
    const first = await aiReview(TEXT, analyze(TEXT));
    expect(first.ok).toBe(true);
    expect(first.items.length).toBe(1);
    const second = await aiReview(TEXT, analyze(TEXT));
    expect(second.ok).toBe(true);
    // Groq was tried once and then skipped; every later request goes straight to Mistral.
    expect(calls.filter((c) => c.includes("groq")).length).toBe(1);
    expect(calls.filter((c) => c.includes("mistral")).length).toBe(2);
  });

  it("keeps the rules-only answer when every provider fails", async () => {
    global.fetch = vi.fn(async () => answer({ error: "down" }, 500)) as unknown as typeof fetch;
    const { aiReview } = await import("../lib/ai");
    const res = await aiReview(TEXT, analyze(TEXT));
    expect(res.ok).toBe(false);
    expect(res.items).toHaveLength(0);
  });

  it("drops a provider answer that is not JSON", async () => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: "Sure! Here are the points:" } }] }), { status: 200 })) as unknown as typeof fetch;
    const { aiReview } = await import("../lib/ai");
    const res = await aiReview(TEXT, analyze(TEXT));
    expect(res.ok).toBe(false);
    expect(res.reason).toBe("bad-json");
  });
});

describe("what a failed pass tells the user", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.GROQ_API_KEY = "test-groq";
    process.env.MISTRAL_API_KEY = "test-mistral";
    delete process.env.BRIEFREADY_MODEL;
  });

  it("names each provider's failure instead of a bare 'unavailable'", async () => {
    global.fetch = vi.fn(async (url: unknown) =>
      new Response(JSON.stringify({ error: "nope" }), { status: String(url).includes("groq") ? 429 : 402 }),
    ) as unknown as typeof fetch;
    const { aiReview } = await import("../lib/ai");
    const res = await aiReview(TEXT, analyze(TEXT));
    expect(res.ok).toBe(false);
    expect(res.detail).toContain("Groq: rate limited");
    expect(res.detail).toContain("Mistral: no credit on the account");
  });

  it("says which provider answered", async () => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ items: [NEW_POINT] }) } }] }), { status: 200 })) as unknown as typeof fetch;
    const { aiReview } = await import("../lib/ai");
    const res = await aiReview(TEXT, analyze(TEXT));
    expect(res.provider).toBe("Groq");
  });
});
