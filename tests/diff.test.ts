import { describe, expect, it } from "vitest";
import { analyze } from "../lib/analyze";
import { carryForward, diffReviews, sameRequestThread } from "../lib/diff";
import { locateQuote } from "../lib/quote";
import { readiness } from "../lib/score";

const first = "We need a website for our bakery. It must have online payments. Budget is Rs 40,000. Deadline is 15 January.";
const second = "We need a website for our bakery. It must have online payments. Budget is Rs 25,000. Deadline is 15 January.";

describe("re-review diff", () => {
  it("keeps what still matches, flags the changed value, and marks new points", () => {
    const a = analyze(first);
    const b = analyze(`${second} It must work on mobile.`);
    const d = diffReviews(a, b);
    expect(d.kept.length).toBeGreaterThan(0);
    const changed = d.changed.find((c) => c.category === "budget");
    expect(changed?.before).toBe("Rs 40,000");
    expect(changed?.after).toBe("Rs 25,000");
    expect(d.added.some((x) => /mobile/i.test(x.after ?? x.title))).toBe(true);
    expect(d.summary).toMatch(/kept/);
    expect(d.summary).toMatch(/changed/);
  });

  it("closes an open point the new request settles", () => {
    const a = analyze("We need a website for our bakery.");
    const b = analyze("We need a website for our bakery. Deadline is 15 January.");
    const d = diffReviews(a, b);
    expect(d.resolved.some((x) => x.category === "timeline")).toBe(true);
  });

  it("carries settled points forward with fresh offsets", () => {
    const a = analyze(first);
    const b = analyze(second);
    const { items, diff } = carryForward(a, b, second);
    const carried = items.find((i) => i.source === "carried" && i.category === "deliverable");
    expect(carried?.label).toBe("confirmed");
    expect(locateQuote(second, carried!.quote!)?.start).toBe(carried?.start);
    expect(diff.changed.some((c) => c.category === "budget")).toBe(true);
  });

  it("reopens only the point that changed, and shows both values", () => {
    const a = analyze(first);
    const b = analyze(second);
    const { items } = carryForward(a, b, second);
    const budget = items.filter((i) => i.category === "budget");
    expect(budget).toHaveLength(1);
    expect(budget[0].label).toBe("unclear");
    expect(budget[0].previous).toBe("Rs 40,000");
    expect(budget[0].quote).toBe("Rs 25,000");
    expect(budget[0].question).toContain("Rs 40,000");
    const payments = items.find((i) => i.category === "feature" && /payments/i.test(i.title));
    expect(payments?.label).toBe("confirmed");
  });

  it("does not duplicate a point that is still open", () => {
    const a = analyze("We need a website for our bakery.");
    const b = analyze("We need a website for our bakery. Please start soon.");
    const { items } = carryForward(a, b, "We need a website for our bakery. Please start soon.");
    const hosting = items.filter((i) => i.category === "hosting");
    expect(hosting).toHaveLength(1);
  });

  it("raises readiness when a changed point is the only thing reopened", () => {
    const a = analyze(first);
    const b = analyze(`${first} It must work on mobile.`);
    const { items } = carryForward(a, b, `${first} It must work on mobile.`);
    expect(readiness(items).percent).toBeGreaterThanOrEqual(readiness(a).percent);
  });
});

describe("when a request is still the same request", () => {
  it("treats a reply added to the thread as the same brief", () => {
    const before = "Hi, we need a website for our bakery. It should look clean and modern. Budget is Rs 40,000 and we need it by 15 January.";
    const after = `${before}\n\nFrom: Priya\n\nActually the budget is Rs 25,000 now, and can we do it by 20 January instead?`;
    expect(sameRequestThread(before, after)).toBe(true);
  });

  it("treats a different project as a new brief", () => {
    const bakery = "Hi, we need a website for our bakery. It should look clean and modern. Budget is Rs 40,000 and we need it by 15 January.";
    const logo = "Need a logo for my cafe. Something nice and creative that pops. 3 concepts, next Friday.";
    expect(sameRequestThread(bakery, logo)).toBe(false);
  });

  it("still works when the request is short", () => {
    expect(sameRequestThread("Build a modern website quickly", "Build a modern website quickly and add a booking page")).toBe(true);
  });
});
