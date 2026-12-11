import { locateQuote, overlaps } from "./quote";
import type { Category, Item, Label, Priority } from "./types";

const CATEGORIES: Category[] = [
  "deliverable", "feature", "scope", "constraint", "technology", "timeline", "budget", "responsibility",
  "audience", "content", "design", "acceptance", "revisions", "hosting", "payment", "quality", "other",
];

export interface RawAiItem {
  label?: unknown;
  category?: unknown;
  title?: unknown;
  quote?: unknown;
  note?: unknown;
  question?: unknown;
  priority?: unknown;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Numeric tokens of a string, commas stripped, with k/lakh/crore style suffixes expanded. */
function numberTokens(s: string): Set<string> {
  const out = new Set<string>();
  const mult: Record<string, number> = { k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, crore: 1e7, crores: 1e7, m: 1e6, million: 1e6 };
  for (const m of s.matchAll(/(\d[\d,]*(?:\.\d+)?)\s?(k|thousand|lakhs?|lacs?|crores?|m|million)?\b/gi)) {
    const raw = m[1].replace(/,/g, "");
    out.add(raw);
    const u = m[2]?.toLowerCase();
    if (u && mult[u]) {
      const v = parseFloat(raw) * mult[u];
      if (Number.isFinite(v)) out.add(String(Math.round(v)));
    }
  }
  return out;
}

/** Every number a title or note states must appear in the quoted source; a mismatch means the model changed the facts. */
function numbersMatchQuote(title: string, note: string, quote: string): boolean {
  const inQuote = numberTokens(quote);
  for (const n of [...numberTokens(title), ...numberTokens(note)]) {
    if (!inQuote.has(n)) return false;
  }
  return true;
}

const TOPIC_STOP = new Set(["no", "not", "the", "a", "an", "of", "and", "for", "to", "is", "are", "in", "on", "at", "by", "with", "client", "request"]);

function topicTokens(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ")
      .split(" ")
      .filter((w) => w.length > 2 && !TOPIC_STOP.has(w)),
  );
}

/** True when two titles are about the same thing, so one point is enough. */
export function sameTopic(a: string, b: string): boolean {
  const ta = topicTokens(a);
  const tb = topicTokens(b);
  if (!ta.size || !tb.size) return false;
  let shared = 0;
  for (const w of ta) if (tb.has(w)) shared++;
  return shared / Math.min(ta.size, tb.size) >= 0.5;
}

/**
 * Turns raw model output into items. The model is only trusted for what the text proves:
 * a confirmed or unclear item needs a quote that is found in the pasted request. Anything
 * else is dropped here. "Missing" items need no quote because they describe an absence.
 */
export function verifyAiItems(text: string, raw: RawAiItem[], existing: Item[]): { items: Item[]; dropped: number } {
  const out: Item[] = [];
  let dropped = 0;
  let n = 0;
  for (const r of raw.slice(0, 40)) {
    const label = str(r.label, 12).toLowerCase() as Label;
    const title = str(r.title, 90);
    const note = str(r.note, 240);
    const catRaw = str(r.category, 20).toLowerCase() as Category;
    const category: Category = CATEGORIES.includes(catRaw) ? catRaw : "other";
    const pr = Number(r.priority);
    const priority: Priority = pr === 1 || pr === 2 || pr === 3 ? (pr as Priority) : 2;
    if (!title || !["confirmed", "unclear", "missing"].includes(label)) {
      dropped++;
      continue;
    }
    if (label === "missing") {
      const question = str(r.question, 300);
      if (!question) {
        dropped++;
        continue;
      }
      // Skip a repeat of an absence the rules already raised, and a restatement
      // of a point that is already on the review. A decision area that is only
      // partly settled can still gain a new absence: a confirmed budget does not
      // settle who pays when.
      const covered = existing.some((i) => i.category === category && category !== "other" && i.label === "missing");
      if (covered) continue;
      if ([...existing, ...out].some((i) => i.category === category && sameTopic(i.title, title))) continue;
      out.push({
        id: `a${++n}`, label, category, title, note: note || "Not covered by the request.", question, priority, source: "ai",
      });
      continue;
    }
    const quote = str(r.quote, 220);
    const loc = quote ? locateQuote(text, quote) : null;
    if (!loc) {
      // No verifiable evidence: a model guess must never appear as a fact, so it is dropped.
      dropped++;
      continue;
    }
    // A real quote with altered numbers (invented budget, changed date or count) is a semantic mismatch: drop it.
    if (!numbersMatchQuote(title, note, loc.quote)) {
      dropped++;
      continue;
    }
    // A model cannot confirm wording the rule engine found vague (e.g. "quickly" is not a deadline).
    if (label === "confirmed" && existing.some((i) => i.label === "unclear" && i.start !== undefined && i.end !== undefined && overlaps(loc.start, loc.end, i.start, i.end))) {
      dropped++;
      continue;
    }
    const clash = [...existing, ...out].some(
      (i) => i.start !== undefined && i.end !== undefined && i.label === label && overlaps(loc.start, loc.end, i.start, i.end),
    );
    if (clash) continue;
    const item: Item = {
      id: `a${++n}`, label, category, title, quote: loc.quote, start: loc.start, end: loc.end,
      note: note || (label === "confirmed" ? "Stated in the request." : "Wording is open to interpretation."),
      priority, source: "ai",
    };
    if (label === "unclear") {
      item.question = str(r.question, 300) || `You wrote "${loc.quote}". What exactly do you mean?`;
    }
    out.push(item);
  }
  return { items: out, dropped };
}

/**
 * Merges verified AI items into the rule-based review. A confirmed AI point
 * settles its decision area, so a rule-based "missing" item for the same
 * category is dropped: the two would otherwise contradict each other
 * (for example "Budget: 5k tak" next to "No budget"). Unclear items settle
 * nothing, so they never drop a missing item. Readiness and coverage are
 * derived from the returned list, so they always reflect the dedupe.
 */
export function mergeAiItems(base: Item[], extra: Item[]): Item[] {
  const settled = new Set(
    extra.filter((i) => i.label === "confirmed" && i.category !== "other").map((i) => i.category),
  );
  const kept = base.filter((i) => !(i.label === "missing" && settled.has(i.category)));
  return [...kept, ...extra];
}
