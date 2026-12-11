import { describe, expect, it } from "vitest";
import { analyze } from "../lib/analyze";
import { applyAnswers, askQuestions, buildAskLink, decodeAnswers, decodeAsk, encodeAnswers, encodeAsk, extractCode } from "../lib/answers";
import { readiness } from "../lib/score";
import type { Item } from "../lib/types";

const request = "We need a website for our bakery. It should look clean. We must have online payments.";

function review(text: string): Item[] {
  return analyze(text);
}

describe("answer link", () => {
  it("round-trips the open questions through a link fragment", () => {
    const payload = askQuestions(review(request), "Bakery website");
    const link = buildAskLink("https://briefready.example", payload);
    expect(link.startsWith("https://briefready.example/ask#")).toBe(true);
    const back = decodeAsk(link);
    expect(back?.title).toBe("Bakery website");
    expect(back?.questions.length).toBe(payload.questions.length);
    expect(back?.questions[0].text).toBe(payload.questions[0].text);
  });

  it("keeps the link short enough to send", () => {
    const link = buildAskLink("https://briefready.04aviral-mishra.workers.dev", askQuestions(review(request), "Bakery website"));
    expect(link.length).toBeLessThan(2400);
  });

  it("only carries open points, most important first", () => {
    const payload = askQuestions(review(request), "Bakery website");
    const items = review(request);
    for (const q of payload.questions) {
      const item = items.find((i) => i.id === q.id)!;
      expect(item.label).not.toBe("confirmed");
      expect(item.question).toBeTruthy();
    }
    const priorities = payload.questions.map((q) => items.find((i) => i.id === q.id)!.priority);
    expect(priorities).toEqual([...priorities].sort((a, b) => a - b));
  });

  it("rejects a link that carries nothing", () => {
    expect(decodeAsk("https://briefready.example/ask#")).toBeNull();
    expect(decodeAsk("not-a-code")).toBeNull();
  });

  it("round-trips the client's answers", () => {
    const code = encodeAnswers({ v: 1, title: "Bakery website", answers: [{ id: "r7", answer: "Rs 25,000 is the budget" }] });
    const back = decodeAnswers(code);
    expect(back?.answers).toEqual([{ id: "r7", answer: "Rs 25,000 is the budget" }]);
  });

  it("accepts the code with a link, a prefix or stray whitespace around it", () => {
    const code = encodeAsk({ v: 1, title: "T", questions: [{ id: "r1", text: "Which pages?", topic: "Pages" }] });
    expect(decodeAsk(`https://x.dev/ask#${code}`)?.questions[0].id).toBe("r1");
    expect(decodeAsk(`  ${code}\n`)?.questions[0].id).toBe("r1");
    expect(extractCode(`https://x.dev/ask?a=${code}`)).toBe(code);
  });
});

describe("applying the client's answers", () => {
  const items = review(request);
  const open = items.filter((i) => i.label !== "confirmed" && i.question);
  const budget = open.find((i) => i.category === "budget")!;
  const deadline = open.find((i) => i.category === "timeline")!;

  it("marks the answered point Confirmed with the client's own words", () => {
    const payload = { v: 1 as const, title: "Bakery", answers: [{ id: budget.id, answer: "Budget is Rs 25,000" }] };
    const r = applyAnswers(items, payload);
    const answered = r.items.find((i) => i.answeredQuestion === budget.id);
    expect(answered?.label).toBe("confirmed");
    expect(answered?.quote).toBe("Budget is Rs 25,000");
    expect(answered?.source).toBe("client");
    // The point keeps its place in the review and is settled there.
    expect(r.items.filter((i) => i.answeredQuestion === budget.id)).toHaveLength(1);
    expect(r.items.some((i) => i.id === budget.id && i.label === "confirmed")).toBe(true);
    expect(r.items.filter((i) => i.category === "budget")).toHaveLength(1);
    expect(r.answered).toBe(1);
  });

  it("raises the readiness score", () => {
    const before = readiness(items).percent;
    const payload = {
      v: 1 as const,
      title: "Bakery",
      answers: [
        { id: budget.id, answer: "Budget is Rs 25,000" },
        { id: deadline.id, answer: "We need it by 15 January" },
      ],
    };
    const after = readiness(applyAnswers(items, payload).items).percent;
    expect(after).toBeGreaterThan(before);
  });

  it("also confirms other decisions the answer states", () => {
    const payload = { v: 1 as const, title: "Bakery", answers: [{ id: budget.id, answer: "Budget is Rs 25,000 and we need it by 15 January" }] };
    const r = applyAnswers(items, payload);
    const cats = r.items.filter((i) => i.label === "confirmed").map((i) => i.category);
    expect(cats).toContain("timeline");
    expect(cats).toContain("budget");
    expect(r.extra).toBeGreaterThan(0);
  });

  it("keeps a non-answer open instead of pretending it settled anything", () => {
    const payload = { v: 1 as const, title: "Bakery", answers: [{ id: budget.id, answer: "not sure" }] };
    const r = applyAnswers(items, payload);
    const still = r.items.find((i) => i.id === budget.id);
    expect(still?.label).not.toBe("confirmed");
    expect(still?.note).toMatch(/does not settle it/);
    expect(r.skipped).toBe(1);
    expect(readiness(r.items).percent).toBe(readiness(items).percent);
  });

  it("ignores an answer for a point that is no longer in the review", () => {
    const payload = { v: 1 as const, title: "Bakery", answers: [{ id: "gone", answer: "Rs 25,000" }] };
    const r = applyAnswers(items, payload);
    expect(r.answered).toBe(0);
    expect(r.skipped).toBe(1);
    expect(r.items).toHaveLength(items.length);
  });

  it("leaves the rest of the review untouched", () => {
    const payload = { v: 1 as const, title: "Bakery", answers: [{ id: budget.id, answer: "Budget is Rs 25,000" }] };
    const r = applyAnswers(items, payload);
    const otherOpen = items.filter((i) => i.id !== budget.id && i.category !== "budget" && i.category !== "timeline");
    for (const i of otherOpen) expect(r.items.some((x) => x.id === i.id)).toBe(true);
  });
});
