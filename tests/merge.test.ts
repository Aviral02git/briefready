import { describe, expect, it } from "vitest";
import { analyze } from "../lib/analyze";
import { mergeAiItems, verifyAiItems } from "../lib/merge";
import { readiness } from "../lib/score";
import type { Item } from "../lib/types";

describe("AI merge dedupe", () => {
  it("drops a rule-based missing item when the AI confirms that category", () => {
    // Rules cannot see this budget wording; the AI can.
    const text = "Build me a site. Paise bas itne hain ki chai bhi mushkil se aaye.";
    const base = analyze(text);
    expect(base.some((i) => i.label === "missing" && i.category === "budget")).toBe(true);
    const { items: extra } = verifyAiItems(text, [
      { label: "confirmed", category: "budget", title: "Budget: very small", quote: "Paise bas itne hain", note: "Client says money is tight.", priority: 1 },
    ], base);
    expect(extra.length).toBe(1);
    const merged = mergeAiItems(base, extra);
    expect(merged.some((i) => i.label === "missing" && i.category === "budget")).toBe(false);
    expect(merged.some((i) => i.category === "budget" && i.label === "confirmed")).toBe(true);
  });
  it("readiness reflects the dedupe, not the contradictory list", () => {
    const text = "Build me a site. Paise bas itne hain ki chai bhi mushkil se aaye.";
    const base = analyze(text);
    const { items: extra } = verifyAiItems(text, [
      { label: "confirmed", category: "budget", title: "Budget: very small", quote: "Paise bas itne hain", priority: 1 },
    ], base);
    const naive = readiness([...base, ...extra]);
    const fixed = readiness(mergeAiItems(base, extra));
    expect(fixed.total).toBe(naive.total - 1);
    expect(fixed.percent).toBeGreaterThan(naive.percent);
  });
  it("an unclear AI item never drops a missing item", () => {
    const text = "Need a website, deadline pe baad mein baat karenge.";
    const base = analyze(text);
    const { items: extra } = verifyAiItems(text, [
      { label: "unclear", category: "timeline", title: "\"baad mein\" is vague", quote: "baad mein baat karenge", question: "Which date?", priority: 1 },
    ], base);
    const merged = mergeAiItems(base, extra);
    expect(merged.some((i) => i.label === "missing" && i.title === "No deadline")).toBe(true);
  });
  it("missing items in untouched categories survive", () => {
    const text = "Build me a site. Paise bas itne hain.";
    const base = analyze(text);
    const { items: extra } = verifyAiItems(text, [
      { label: "confirmed", category: "budget", title: "Budget: very small", quote: "Paise bas itne hain", priority: 1 },
    ], base);
    const merged = mergeAiItems(base, extra);
    for (const cat of ["acceptance", "hosting", "revisions"] as const) {
      const before = base.filter((i) => i.label === "missing" && i.category === cat).length;
      const after = merged.filter((i) => i.label === "missing" && i.category === cat).length;
      expect(after).toBe(before);
    }
  });
});
