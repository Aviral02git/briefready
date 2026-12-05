import { describe, expect, it } from "vitest";
import { analyze } from "../lib/analyze";
import { coverage, readiness } from "../lib/score";
import type { Item } from "../lib/types";

const item = (label: Item["label"], category: Item["category"]): Item => ({
  id: Math.random().toString(36).slice(2),
  label,
  category,
  title: "t",
  note: "n",
  priority: 2,
  source: "rules",
});

describe("readiness", () => {
  it("is the share of points that need no follow-up", () => {
    const items = [item("confirmed", "budget"), item("confirmed", "timeline"), item("unclear", "budget"), item("missing", "hosting")];
    const r = readiness(items);
    expect(r.settled).toBe(2);
    expect(r.total).toBe(4);
    expect(r.percent).toBe(50);
  });
  it("is 100 when everything is confirmed and 0 for an empty review", () => {
    expect(readiness([item("confirmed", "budget")]).percent).toBe(100);
    expect(readiness([]).percent).toBe(0);
  });
});

describe("coverage", () => {
  it("marks an area settled only when every point in it is confirmed", () => {
    const items = [item("confirmed", "budget"), item("unclear", "timeline")];
    const areas = coverage(items);
    expect(areas.find((a) => a.key === "budget")?.status).toBe("settled");
    expect(areas.find((a) => a.key === "timeline")?.status).toBe("open");
  });
  it("skips areas the request never touches", () => {
    const areas = coverage([item("confirmed", "budget")]);
    expect(areas.map((a) => a.key)).toEqual(["budget"]);
  });
  it("groups features and scope into one area", () => {
    const areas = coverage([item("confirmed", "feature"), item("confirmed", "scope")]);
    expect(areas.find((a) => a.key === "scope")?.status).toBe("settled");
  });
});

describe("contact details and links in the request", () => {
  it("confirms a shared email with a quote", () => {
    const items = analyze("Build me a portfolio site. Reach me at rita.shah@example.com for the content.");
    const email = items.find((i) => i.category === "other" && i.title.startsWith("Email shared"));
    expect(email?.label).toBe("confirmed");
    expect(email?.quote).toBe("rita.shah@example.com");
  });
  it("confirms a shared phone number, not a budget", () => {
    const items = analyze("Need a landing page, budget ₹40,000. Call me on +91 63882 44119.");
    const phone = items.find((i) => i.title.startsWith("Phone shared"));
    expect(phone?.quote).toBe("+91 63882 44119");
    expect(items.filter((i) => i.category === "other" && i.title.startsWith("Phone"))).toHaveLength(1);
  });
  it("ignores digit runs that are not phone numbers", () => {
    const items = analyze("Deadline is 26 January 2027 and the budget is 40000 rupees.");
    expect(items.filter((i) => i.title.startsWith("Phone shared"))).toHaveLength(0);
  });
  it("confirms a shared link", () => {
    const items = analyze("Please copy the flow from https://example.com/signup for our app.");
    const link = items.find((i) => i.title.startsWith("Link shared"));
    expect(link?.quote).toBe("https://example.com/signup");
  });
});
