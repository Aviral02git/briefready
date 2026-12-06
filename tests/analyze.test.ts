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

describe("Hinglish (romanized Hindi-English) requests", () => {
  const bakery =
    "Mujhe ek website chahiye apne bakery ke liye. Thodi modern si honi chahiye aur jaldi ban jaye. Budget zyada nahi hai, around 15000-20000 rupees tak. WhatsApp pe order aane chahiye aur cakes ki photos bhi daalni hain. Site fast chalni chahiye mobile pe.";
  it("flags Hinglish urgency and price feelings as unclear with verified quotes", () => {
    const unclear = find(bakery, "unclear");
    const quotes = unclear.map((i) => i.quote!.toLowerCase());
    expect(quotes).toEqual(expect.arrayContaining(["jaldi", "budget zyada nahi", "fast"]));
    for (const i of unclear) expect(isVerifiedQuote(bakery, i.quote!)).toBe(true);
  });
  it("confirms the budget range, WhatsApp and mobile layout", () => {
    const confirmed = find(bakery, "confirmed");
    expect(confirmed.some((i) => i.quote === "15000-20000 rupees")).toBe(true);
    expect(confirmed.some((i) => i.title === "Chat or messaging")).toBe(true);
    expect(confirmed.some((i) => i.title === "Mobile friendly layout")).toBe(true);
  });
  it("keeps the deadline missing even when jaldi is said", () => {
    expect(find(bakery, "missing", "timeline").some((i) => i.title === "No deadline")).toBe(true);
  });
  const gym =
    "Hi, hame gym ke liye ek app banwana hai. Simple sa ho, members login kar sakein aur classes ki booking ho sake. Design ekdum classy lage, wagera wagera. Online payment bhi hona chahiye. Deadline thodi jaldi hai, next month tak ho jaye to best rahega.";
  it("treats 'ek app' as a mobile app deliverable and flags wagera as open-ended", () => {
    const confirmed = find(gym, "confirmed");
    expect(confirmed.some((i) => i.category === "deliverable" && /app/i.test(i.title))).toBe(true);
    expect(find(gym, "unclear").map((i) => i.quote!.toLowerCase())).toEqual(
      expect.arrayContaining(["wagera", "jaldi hai"]),
    );
  });
  it("flags Hinglish quality words next to design nouns", () => {
    const text = "Design bilkul acchi si honi chahiye, badhiya lage.";
    const unclear = find(text, "unclear");
    expect(unclear.map((i) => i.quote!.toLowerCase())).toEqual(
      expect.arrayContaining(["acchi si", "badhiya"]),
    );
  });
  it("reads Hinglish relative timing as relative, not a fixed date", () => {
    const text = "Agle mahine tak chahiye, is hafte start karo.";
    const timeline = find(text, "confirmed", "timeline");
    expect(timeline.length).toBeGreaterThanOrEqual(1);
    expect(timeline.every((i) => /relative/i.test(i.note))).toBe(true);
  });
  it("reads 'se' budget ranges in Hinglish", () => {
    const text = "Budget 5000 se 8000 rupay tak hai.";
    expect(find(text, "confirmed", "budget").some((i) => /5000/.test(i.quote!))).toBe(true);
  });
});

describe("tester bug reports (Dec 5)", () => {
  it("reads festival and relative dates as deadlines: 'before Diwali'", () => {
    const text = "We need the landing page ready before Diwali.";
    const timeline = find(text, "confirmed", "timeline");
    expect(timeline.some((i) => /diwali/i.test(i.quote!))).toBe(true);
    expect(timeline.every((i) => /relative/i.test(i.note))).toBe(true);
    expect(find(text, "missing", "timeline").some((i) => i.title === "No deadline")).toBe(false);
  });
  it("reads more festivals and holiday dates", () => {
    for (const t of ["launch by Eid", "ready before Christmas", "live before New Year", "around Black Friday"]) {
      expect(find(t, "confirmed", "timeline").length).toBeGreaterThanOrEqual(1);
    }
  });
  it("reads 'k tak' budgets: '5k tak'", () => {
    const text = "Budget 5k tak hai, usse zyada nahi.";
    expect(find(text, "confirmed", "budget").some((i) => /5k/.test(i.quote!))).toBe(true);
    expect(find(text, "missing").some((i) => i.title === "No budget")).toBe(false);
  });
  it("reads 'max' budgets too", () => {
    expect(find("Can spend 20k max.", "confirmed", "budget").some((i) => /20k/.test(i.quote!))).toBe(true);
  });
  it("flags capitalised brand references: 'Same as Practo but better'", () => {
    const text = "Same as Practo but better, for dental clinics.";
    const unclear = find(text, "unclear");
    expect(unclear.some((i) => /reference to another product/i.test(i.title) && /Practo/.test(i.quote!))).toBe(true);
  });
  it("still flags lowercase references and does not flag ordinary words", () => {
    expect(find("like Swiggy", "unclear").some((i) => /Swiggy/.test(i.quote!))).toBe(true);
    expect(find("we like simple designs", "unclear").filter((i) => /reference/i.test(i.title)).length).toBe(0);
  });
  it("does not call a bare 'app' a mobile app: platform must be asked", () => {
    const text = "Need an app for my dental clinic where patients can book appointments. Budget 40k tak, before Diwali.";
    const confirmed = find(text, "confirmed");
    expect(confirmed.some((i) => i.category === "deliverable" && i.title === "Mobile app")).toBe(false);
    expect(confirmed.some((i) => i.category === "deliverable" && i.title === "App")).toBe(true);
    expect(find(text, "missing", "technology").some((i) => i.title === "App platform not chosen")).toBe(true);
  });
  it("does not ask for the app platform when it is stated", () => {
    const text = "Need an Android app for my clinic.";
    expect(find(text, "confirmed").some((i) => i.title === "Mobile app")).toBe(true);
    expect(find(text, "missing").some((i) => i.title === "App platform not chosen")).toBe(false);
  });
  it("'mobile app' and 'web app' are not double counted as a generic app", () => {
    const text = "Build a mobile app and a web app.";
    const delivs = find(text, "confirmed", "deliverable");
    expect(delivs.filter((i) => i.title === "App").length).toBe(0);
    expect(delivs.some((i) => i.title === "Mobile app")).toBe(true);
    expect(delivs.some((i) => i.title === "Web application")).toBe(true);
  });
});

describe("edge regressions from tester inputs", () => {
  it("'smoother and more modern' is not an open-ended list", () => {
    const text = "Make the onboarding smoother and more modern. Need it ASAP.";
    const unclear = find(text, "unclear");
    expect(unclear.some((i) => i.quote === "and more")).toBe(false);
    expect(unclear.some((i) => /modern/i.test(i.quote!))).toBe(true);
  });
  it("trailing 'and more.' still flags", () => {
    expect(find("I need login, search and more.", "unclear").some((i) => /and more/.test(i.quote!))).toBe(true);
  });
  it("'budget thoda kam hai' is a price feeling", () => {
    expect(find("Budget thoda kam hai, 8k tak chalega.", "unclear").some((i) => /thoda kam/i.test(i.quote!))).toBe(true);
  });
});

describe("review-driven regressions (Dec 2026 independent review)", () => {
  it("excluded features are not confirmed: 'without a blog or contact form'", () => {
    const text = "Build a website without a blog or contact form.";
    const confirmed = find(text, "confirmed");
    expect(confirmed.some((i) => i.category === "feature" && /blog/i.test(i.title))).toBe(false);
    expect(confirmed.some((i) => i.category === "feature" && /contact form/i.test(i.title))).toBe(false);
    expect(confirmed.some((i) => /^Excludes: Blog$/i.test(i.title))).toBe(true);
    expect(confirmed.some((i) => /^Excludes: Contact form$/i.test(i.title))).toBe(true);
    expect(find(text, "missing").some((i) => i.title === "No exclusions stated")).toBe(false);
  });
  it("positive features still confirm: 'Build a blog with a contact form'", () => {
    const confirmed = find("Build a blog with a contact form.", "confirmed");
    expect(confirmed.some((i) => /blog/i.test(i.title))).toBe(true);
    expect(confirmed.some((i) => /contact form/i.test(i.title))).toBe(true);
  });
  it("'No blog now, maybe in phase two' keeps the uncertainty", () => {
    const items = find("Build a website. No blog now, maybe in phase two.", "unclear");
    expect(items.some((i) => /Possibly excluded: Blog/i.test(i.title))).toBe(true);
    expect(find("Build a website. No blog now, maybe in phase two.", "confirmed").some((i) => i.category === "feature" && /blog/i.test(i.title))).toBe(false);
  });
  it("a past cost is not the current budget", () => {
    const text = "Build a website for 10 customers. My old website cost 5000 rupees. The budget for this project is not decided.";
    const items = analyze(text);
    expect(items.some((i) => i.label === "confirmed" && i.category === "budget")).toBe(false);
    expect(items.some((i) => i.label === "unclear" && i.category === "budget" && /5000/.test(i.title))).toBe(true);
  });
  it("a negated amount is not a confirmed budget", () => {
    const items = analyze("Build a website. Budget is not 5000 rupees, that is too low.");
    expect(items.some((i) => i.label === "confirmed" && i.category === "budget" && /5000/.test(i.title))).toBe(false);
  });
  it("a clearly stated budget still confirms", () => {
    const items = analyze("Build a website. Current project budget is ₹5,000.");
    expect(items.some((i) => i.label === "confirmed" && i.category === "budget" && /5,000/.test(i.title))).toBe(true);
  });
  it("'around 5 pages' stays approximate and asks which pages", () => {
    const text = "Make a website with around 5 pages and some features.";
    const items = analyze(text);
    expect(items.some((i) => i.label === "confirmed" && i.category === "scope" && /5 pages/.test(i.title))).toBe(false);
    expect(items.some((i) => i.label === "unclear" && /About 5 pages/.test(i.title))).toBe(true);
    expect(items.some((i) => i.label === "missing" && i.title === "Pages, screens or features not listed")).toBe(true);
  });
  it("an impossible date is flagged, not confirmed", () => {
    const items = analyze("Build a website by 31 February 2027.");
    expect(items.some((i) => i.label === "confirmed" && i.category === "timeline" && /31 February/.test(i.title))).toBe(false);
    expect(items.some((i) => i.label === "unclear" && i.category === "timeline" && /31 February/.test(i.title))).toBe(true);
  });
  it("real dates still confirm, including leap day", () => {
    expect(analyze("Build a website by 28 February 2027.").some((i) => i.label === "confirmed" && i.category === "timeline")).toBe(true);
    expect(analyze("Build a website by 29 February 2028.").some((i) => i.label === "confirmed" && i.category === "timeline")).toBe(true);
    expect(analyze("Build a website by 29 February 2027.").some((i) => i.label === "unclear" && i.category === "timeline")).toBe(true);
  });
});
