import type { Category, Item } from "./types";

/**
 * Brief readiness: the share of review points that need no follow-up.
 * Confirmed points are settled; unclear and missing points are not.
 */
export interface Readiness {
  /** 0-100. 100 means every point raised is confirmed. */
  percent: number;
  settled: number;
  total: number;
}

export function readiness(items: Item[]): Readiness {
  const settled = items.filter((i) => i.label === "confirmed").length;
  const total = items.length;
  return { percent: total ? Math.round((settled / total) * 100) : 0, settled, total };
}

export type CoverageStatus = "settled" | "open";

export interface CoverageArea {
  key: string;
  label: string;
  status: CoverageStatus;
  /** Number of open (unclear or missing) points in the area. */
  openCount: number;
}

const AREAS: Array<{ key: string; label: string; cats: Category[] }> = [
  { key: "deliverable", label: "Deliverable", cats: ["deliverable"] },
  { key: "scope", label: "Scope and features", cats: ["scope", "feature"] },
  { key: "timeline", label: "Deadline", cats: ["timeline"] },
  { key: "budget", label: "Budget", cats: ["budget"] },
  { key: "technology", label: "Platform and tools", cats: ["technology", "constraint"] },
  { key: "audience", label: "Audience", cats: ["audience"] },
  { key: "content", label: "Content and roles", cats: ["content", "responsibility"] },
  { key: "design", label: "Design direction", cats: ["design"] },
  { key: "acceptance", label: "Definition of done", cats: ["acceptance", "quality"] },
  { key: "revisions", label: "Revisions", cats: ["revisions"] },
  { key: "hosting", label: "Hosting and upkeep", cats: ["hosting"] },
  { key: "payment", label: "Payment terms", cats: ["payment"] },
];

/**
 * Decision-area coverage for the review: one entry per area the request
 * touches, "settled" when every point in it is confirmed, else "open".
 */
export function coverage(items: Item[]): CoverageArea[] {
  const out: CoverageArea[] = [];
  for (const a of AREAS) {
    const inArea = items.filter((i) => a.cats.includes(i.category));
    if (!inArea.length) continue;
    const openCount = inArea.filter((i) => i.label !== "confirmed").length;
    out.push({ key: a.key, label: a.label, status: openCount ? "open" : "settled", openCount });
  }
  return out;
}
