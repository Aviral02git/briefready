import { describe, expect, it } from "vitest";
import { HISTORY_KEY, HISTORY_LIMIT, deleteBrief, listBriefs, saveBrief, titleOf, type BriefRecord } from "../lib/history";

function fakeStore() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    raw: data,
  };
}

const rec = (id: string, text: string, at = 1): BriefRecord => ({
  id,
  title: titleOf(text),
  createdAt: at,
  updatedAt: at,
  text,
  items: [],
  outputs: null,
  mode: "single",
  readiness: 0,
});

describe("brief history", () => {
  it("saves, lists newest first and deletes", () => {
    const s = fakeStore();
    saveBrief(s, rec("a", "Bakery website", 1));
    saveBrief(s, rec("b", "Fitness app", 2));
    const list = listBriefs(s);
    expect(list.map((r) => r.id)).toEqual(["b", "a"]);
    expect(deleteBrief(s, "b").map((r) => r.id)).toEqual(["a"]);
    expect(listBriefs(s)).toHaveLength(1);
  });

  it("updates an existing entry instead of duplicating it", () => {
    const s = fakeStore();
    saveBrief(s, rec("a", "Bakery website"));
    saveBrief(s, { ...rec("a", "Bakery website v2"), readiness: 40 });
    const list = listBriefs(s);
    expect(list).toHaveLength(1);
    expect(list[0].readiness).toBe(40);
  });

  it("caps the list so local storage cannot grow without limit", () => {
    const s = fakeStore();
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) saveBrief(s, rec(`r${i}`, `Request number ${i}`, i));
    expect(listBriefs(s)).toHaveLength(HISTORY_LIMIT);
  });

  it("survives a corrupt save", () => {
    const s = fakeStore();
    s.setItem(HISTORY_KEY, "{not json");
    expect(listBriefs(s)).toEqual([]);
    saveBrief(s, rec("a", "Bakery website"));
    expect(listBriefs(s)).toHaveLength(1);
  });

  it("names a saved request from its first real line", () => {
    expect(titleOf("Hi, we need a bakery website")).toBe("Hi, we need a bakery website");
    expect(titleOf("[05/12/26, 9:15 PM] Priya: We need a bakery website")).toBe("We need a bakery website");
    expect(titleOf("From: Priya\nSubject: Website\n\nWe need a bakery website")).toBe("We need a bakery website");
    expect(titleOf("")).toBe("Untitled request");
    expect(titleOf("x".repeat(120)).length).toBeLessThanOrEqual(64);
  });
});
