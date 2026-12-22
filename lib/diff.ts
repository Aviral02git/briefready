/**
 * Re-review diff.
 *
 * A client's request changes. On the updated version this compares the new
 * review against the saved one: points that are still settled stay settled,
 * only what is new or altered is reopened, and the user can see what moved.
 *
 * A point the client confirmed through the answer link keeps standing unless the
 * updated request states a new value for that decision.
 */
import { locateQuote } from "./quote";
import { SINGLE_VALUE_CATEGORIES, type Category, type Item } from "./types";

export type DiffStatus = "kept" | "changed" | "added" | "resolved" | "dropped";

export interface DiffEntry {
  status: DiffStatus;
  category: Category;
  title: string;
  /** Quote on the earlier review. */
  before?: string;
  /** Quote on the new review. */
  after?: string;
}

export interface ReviewDiff {
  kept: DiffEntry[];
  changed: DiffEntry[];
  added: DiffEntry[];
  resolved: DiffEntry[];
  dropped: DiffEntry[];
  summary: string;
}

const DECISION = new Set<Category>(SINGLE_VALUE_CATEGORIES);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Title with its type prefix removed, so "Budget: Rs 40,000" compares on the value. */
function bare(title: string): string {
  return norm(title.replace(/^(?:budget|timing|technology|platform|requirement|context|client|builder|excludes)\s*:\s*/i, ""));
}

const keyOf = (i: Item) => `${i.category}|${bare(i.title)}`;

interface Pair {
  prev: Item;
  next: Item;
}

/**
 * Matches points between the two reviews. Exact topic keys first, then a
 * leftover point in the same decision area when each side has exactly one and
 * both state something: that is the "same decision, new value" case. Two
 * absences are never paired, because an absence has no value to compare.
 */
function matchPairs(prev: Item[], next: Item[]): Pair[] {
  const pairs: Pair[] = [];
  const usedNext = new Set<Item>();
  const usedPrev = new Set<Item>();
  for (const p of prev) {
    const n = next.find((x) => !usedNext.has(x) && keyOf(x) === keyOf(p));
    if (!n) continue;
    usedNext.add(n);
    usedPrev.add(p);
    pairs.push({ prev: p, next: n });
  }
  for (const p of prev) {
    if (usedPrev.has(p) || !p.quote) continue;
    const sameCat = next.filter((n) => !usedNext.has(n) && n.category === p.category && !!n.quote);
    const prevSameCat = prev.filter((q) => !usedPrev.has(q) && q.category === p.category && !!q.quote);
    if (sameCat.length === 1 && prevSameCat.length === 1) {
      usedNext.add(sameCat[0]);
      usedPrev.add(p);
      pairs.push({ prev: p, next: sameCat[0] });
    }
  }
  return pairs;
}

function entry(status: DiffStatus, i: Item, before?: string, after?: string): DiffEntry {
  return { status, category: i.category, title: i.title, before, after };
}

function summarise(d: Omit<ReviewDiff, "summary">): string {
  const bits: string[] = [];
  if (d.kept.length) bits.push(`${d.kept.length} kept`);
  if (d.changed.length) bits.push(`${d.changed.length} changed`);
  if (d.added.length) bits.push(`${d.added.length} new`);
  const closed = d.resolved.length + d.dropped.length;
  if (closed) bits.push(`${closed} closed`);
  return bits.length ? bits.join(", ") : "Nothing to compare yet";
}

/**
 * Builds the item list for the updated review and the diff that explains it.
 * Settled points are carried over when their quote still appears in the new
 * request; a changed decision is reopened with both versions quoted.
 */
export function carryForward(prev: Item[], next: Item[], nextText: string): { items: Item[]; diff: ReviewDiff } {
  const pairs = matchPairs(prev, next);
  const out: Item[] = [];
  const kept: DiffEntry[] = [];
  const changed: DiffEntry[] = [];
  const added: DiffEntry[] = [];
  const resolved: DiffEntry[] = [];
  const dropped: DiffEntry[] = [];
  const usedNext = new Set<Item>();
  const usedPrev = new Set<Item>();

  for (const { prev: p, next: n } of pairs) {
    usedPrev.add(p);
    usedNext.add(n);
    const loc = p.quote ? locateQuote(nextText, p.quote) : null;
    const sameQuote = norm(p.quote ?? "") === norm(n.quote ?? "");

    // A point the client confirmed in their own words outranks a vaguer
    // restatement in the request; a new explicit value reopens it.
    if (p.source === "client" && p.label === "confirmed") {
      if (n.label === "confirmed" && !sameQuote) {
        out.push({
          ...n,
          label: "unclear",
          priority: 1,
          previous: p.quote,
          note: `The client had confirmed "${p.quote}", and this request now says "${n.quote}".`,
          question: `The client confirmed "${p.quote}"; the request now says "${n.quote}". Which one should the brief follow?`,
        });
        changed.push(entry("changed", n, p.quote, n.quote));
      } else {
        out.push(p);
        kept.push(entry("kept", p, p.quote, n.quote ?? p.quote));
      }
      continue;
    }

    if (p.label === "confirmed" && n.label === "confirmed" && sameQuote) {
      out.push({
        ...p,
        start: loc ? loc.start : p.start,
        end: loc ? loc.end : p.end,
        quote: loc ? loc.quote : p.quote,
        source: "carried",
        note: "Settled in the earlier review and still stated in the request.",
        message: undefined,
        speaker: undefined,
      });
      kept.push(entry("kept", n, p.quote, n.quote));
      continue;
    }
    if (p.label === "confirmed" && n.label === "confirmed") {
      out.push({
        ...n,
        label: "unclear",
        priority: 1,
        previous: p.quote,
        note: `Changed since the earlier review, which settled it as "${p.quote}".`,
        question: `Earlier you confirmed "${p.quote}"; the request now says "${n.quote}". Which one should the brief follow?`,
      });
      changed.push(entry("changed", n, p.quote, n.quote));
      continue;
    }
    if (p.label === "confirmed") {
      // Settled before, but the updated request no longer states it.
      out.push(n);
      dropped.push(entry("dropped", n, p.quote, n.quote ?? n.title));
      continue;
    }
    if (n.label === "confirmed") {
      out.push(n);
      resolved.push(entry("resolved", n, p.quote ?? p.title, n.quote));
      continue;
    }
    // Still open on both sides: keep the newer wording only.
    out.push(n);
    if (p.label === n.label && norm(p.quote ?? p.title) === norm(n.quote ?? n.title)) kept.push(entry("kept", n, p.quote, n.quote));
    else changed.push(entry("changed", n, p.quote ?? p.title, n.quote ?? n.title));
  }

  // A point the client confirmed in their own words keeps standing, unless the
  // updated request states a new value in that decision area (that pair is
  // handled above and comes back as "changed").
  for (const p of prev) {
    if (usedPrev.has(p) || p.source !== "client" || p.label !== "confirmed") continue;
    usedPrev.add(p);
    out.push(p);
    kept.push(entry("kept", p, p.quote, p.quote));
    if (!DECISION.has(p.category)) continue;
    for (const n of next) {
      if (usedNext.has(n) || n.category !== p.category) continue;
      usedNext.add(n);
    }
  }

  for (const n of next) {
    if (usedNext.has(n)) continue;
    out.push(n);
    added.push(entry("added", n, undefined, n.quote));
  }
  for (const p of prev) {
    if (usedPrev.has(p)) continue;
    if (p.label === "confirmed") dropped.push(entry("dropped", p, p.quote ?? p.title, undefined));
    else resolved.push(entry("resolved", p, p.quote ?? p.title, undefined));
  }

  const body = { kept, changed, added, resolved, dropped };
  return { items: out, diff: { ...body, summary: summarise(body) } };
}

/** Comparison only, without building the new item list. */
export function diffReviews(prev: Item[], next: Item[]): ReviewDiff {
  return carryForward(prev, next, "").diff;
}

/**
 * True when the newer text is the same request again: a client replied, or the
 * user added to what they had. A request about a different project is a new
 * brief, so no re-review diff is shown for it.
 */
export function sameRequestThread(earlier: string, next: string): boolean {
  const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  const before = words(earlier);
  const after = words(next);
  if (before.size < 5) return false;
  let shared = 0;
  for (const w of before) if (after.has(w)) shared += 1;
  const need = Math.min(6, before.size);
  return shared >= need && shared / before.size >= 0.7;
}
