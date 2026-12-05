import { describe, expect, it } from "vitest";
import { analyze } from "../lib/analyze";
import { deriveOutputs } from "../lib/derive";
import { isVerifiedQuote } from "../lib/quote";
import { coverage, readiness } from "../lib/score";

/**
 * Hostile inputs: whatever a judge pastes, the engine must not throw,
 * every quoted item must verify against the source, and outputs must derive.
 */
const CASES: Record<string, string> = {
  "emoji and unicode": "Need a website 🚀 for my café ☕ budget ₹50,000 💰 by 20 January 🗓️ make it zabardast 👌",
  "html injection": 'Build a store <script>alert(1)</script> with <b>payments</b> & "quotes" -- ASAP',
  "markdown junk": "# Website\n\n- **pages**: 5\n- budget: 2000 USD\n\n```code block```\n[link](https://x.co)",
  "only a url": "https://example.com please copy this",
  "single word": "website",
  "all caps": "BUILD ME AN APP LIKE ZOMATO BUT FOR BOOKS. BUDGET 1 LAKH. ASAP!!!",
  "hinglish": "Mujhe ek website chahiye apni dukaan ke liye, jaldi, budget kam hai, 10,000 tak",
  "contradictory budgets": "Budget is 500 dollars. Actually make it 1500 dollars. Total 800 dollars max.",
  "repeated text": "Need a portal. ".repeat(500),
  "digit soup": "Call 2026 on 26/01/2027 or 12-12-2026, reference 9876543210",
  "curly quotes": "It must look “premium” and ‘trustworthy’ — not gaudy…",
  "blank": "\n\n\n   \n\t\n",
  "code paste": "function build(){ return fetch('/api') } build this backend by Friday, $3k",
};

describe("adversarial inputs", () => {
  for (const [name, text] of Object.entries(CASES)) {
    it(`${name}: never throws, every quote verifies, outputs derive`, () => {
      const items = analyze(text);
      for (const i of items.filter((x) => x.label !== "missing")) {
        expect(isVerifiedQuote(text, i.quote)).toBe(true);
      }
      const o = deriveOutputs(text, items);
      expect(o.brief.length).toBeGreaterThan(0);
      expect(readiness(items).percent).toBeGreaterThanOrEqual(0);
      expect(Array.isArray(coverage(items))).toBe(true);
    });
  }

  it("contradictory budgets are all shown as stated (flagging conflicts is Round 3 scope)", () => {
    const items = analyze(CASES["contradictory budgets"]);
    const budgets = items.filter((i) => i.category === "budget" && i.label === "confirmed");
    expect(budgets.length).toBeGreaterThanOrEqual(2);
  });

  it("curly-quoted style words are still flagged vague", () => {
    const items = analyze(CASES["curly quotes"]);
    const unclear = items.filter((i) => i.label === "unclear");
    expect(unclear.some((i) => i.quote?.includes("premium"))).toBe(true);
    expect(unclear.some((i) => i.quote?.includes("trustworthy"))).toBe(true);
  });

  it("an all-caps brand reference is caught", () => {
    const items = analyze(CASES["all caps"]);
    expect(items.some((i) => i.label === "unclear" && i.quote?.includes("ZOMATO"))).toBe(true);
  });

  it("digit soup is never read as a phone number", () => {
    const items = analyze(CASES["digit soup"]);
    expect(items.filter((i) => i.title.startsWith("Phone shared"))).toHaveLength(1);
    expect(items.find((i) => i.title.startsWith("Phone shared"))?.quote).toBe("9876543210");
  });

  it("blank input yields only missing items, no crash", () => {
    const items = analyze(CASES["blank"]);
    expect(items.every((i) => i.label === "missing")).toBe(true);
  });
});
