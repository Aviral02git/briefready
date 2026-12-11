/**
 * Changes of mind and contradictions across a pasted thread.
 *
 * Two kinds are reported, both with the client's own words on each side:
 *  - "changed": the same decision is stated with a different value later
 *    (a budget, a deadline, a platform, a count, the deliverable, a reference).
 *  - "contradiction": something asked for earlier is ruled out later
 *    ("must have a contact form" ... "no contact form").
 *
 * The earlier point is reopened in the review, because the pair cannot both stand.
 */
import { analyze } from "./analyze";
import { FEATURES } from "./lexicon";
import type { Category, Item } from "./types";
import type { ThreadMessage } from "./thread";

export interface ConflictSide {
  message: number;
  speaker: string;
  quote: string;
}

export interface Conflict {
  id: string;
  kind: "changed" | "contradiction";
  category: Category;
  topic: string;
  a: ConflictSide;
  b: ConflictSide;
  note: string;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const MULT: Record<string, number> = {
  k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, crore: 1e7, crores: 1e7, m: 1e6, million: 1e6,
};

/** Money as a comparable number, so "Rs 40,000" and "40k" match and "25k" does not. */
export function amountOf(quote: string): string {
  const m = quote.replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(k|thousand|lakhs?|lacs?|crores?|m|million)?/i);
  if (!m) return norm(quote);
  const unit = m[2]?.toLowerCase();
  const value = parseFloat(m[1]) * (unit && MULT[unit] ? MULT[unit] : 1);
  return String(Math.round(value));
}

const TOPICS: Record<string, string> = {
  budget: "Budget",
  timeline: "Deadline",
  technology: "Platform and tools",
  deliverable: "What is being built",
  reference: "Design reference",
  revisions: "Revision rounds",
};

interface Value {
  slot: string;
  topic: string;
  category: Category;
  value: string;
  quote: string;
  message: ThreadMessage;
}

function valuesIn(msg: ThreadMessage): Value[] {
  const out: Value[] = [];
  for (const i of analyze(msg.text)) {
    if (i.label !== "confirmed") continue;
    const push = (slot: string, value: string, category: Category, topic = TOPICS[slot]) =>
      out.push({ slot, topic, category, value, quote: i.quote ?? i.title, message: msg });
    if (i.category === "budget") push("budget", amountOf(i.quote ?? ""), "budget");
    else if (i.category === "timeline") push("timeline", norm((i.quote ?? "").replace(/^(?:by|before|until|on|due|deadline(?: is)?)\s+/i, "")), "timeline");
    else if (i.category === "technology") push("technology", norm(i.title.replace(/^(?:Technology|Platform):\s*/i, "")), "technology");
    else if (i.category === "deliverable") push("deliverable", norm(i.title), "deliverable");
    else if (i.category === "revisions") push("revisions", norm(i.title), "revisions");
    else if (i.category === "scope" && /^Reference to another product/i.test(i.title)) push("reference", norm(i.quote ?? i.title), "scope");
    else {
      const count = i.title.match(/^(\d+)\s+([a-z]+)/i);
      if (count && i.category === "scope") push(`count:${count[2].toLowerCase()}`, count[1], "scope", `Number of ${count[2].toLowerCase()}`);
    }
  }
  return out;
}

const FEATURE_BY_NAME = new Map(FEATURES.map((f) => [f.name, f.re]));
const NEGATION = /\b(?:no|not|without|don'?t|do not|doesn'?t|skip|skipping|drop|dropping|remove|removing|cancel|cancelled|canceled|out of scope|not needed|not required|instead of)\b/i;

function sentences(text: string): Array<{ text: string; start: number }> {
  const out: Array<{ text: string; start: number }> = [];
  const re = /[^.!?\n]+[.!?]*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[0].trim()) out.push({ text: m[0].trim(), start: m.index + m[0].indexOf(m[0].trim()) });
  }
  return out;
}

/** The sentence around a match, so a conflict shows the client's full statement rather than one word. */
function sentenceAround(text: string, start: number, end: number): string {
  let a = start;
  let b = end;
  while (a > 0 && !/[.!?\n]/.test(text[a - 1])) a--;
  while (b < text.length && !/[.!?\n]/.test(text[b])) b++;
  const out = text.slice(a, b).trim();
  return out.length > 180 ? `${out.slice(0, 177)}...` : out;
}

/**
 * Finds every point the thread states twice with different values, and every
 * point it asks for and later rules out.
 */
export function findConflicts(messages: ThreadMessage[]): Conflict[] {
  const out: Conflict[] = [];
  const all: Value[] = [];
  for (const m of messages) all.push(...valuesIn(m));

  const slots = [...new Set(all.map((v) => v.slot))];
  for (const slot of slots) {
    const list = all.filter((v) => v.slot === slot);
    if (list.length < 2) continue;
    const first = list[0];
    const later = list.filter((v) => v.value !== first.value);
    if (!later.length) continue;
    const last = later[later.length - 1];
    out.push({
      id: `x${out.length + 1}`,
      kind: "changed",
      category: first.category,
      topic: first.topic,
      a: { message: first.message.index, speaker: first.message.speaker, quote: first.quote },
      b: { message: last.message.index, speaker: last.message.speaker, quote: last.quote },
      note: `${first.topic} is stated twice with different values. The later message is the newer one, but only the client can say which stands.`,
    });
  }

  // Something asked for, then ruled out.
  const asked = new Map<string, { item: Item; message: ThreadMessage }>();
  for (const m of messages) {
    for (const i of analyze(m.text)) {
      if (i.category === "feature" && i.label === "confirmed" && !asked.has(i.title)) asked.set(i.title, { item: i, message: m });
    }
  }
  for (const [name, first] of asked) {
    const re = FEATURE_BY_NAME.get(name);
    if (!re) continue;
    for (const m of messages) {
      if (m.index <= first.message.index) continue;
      const hit = sentences(m.text).find((s) => NEGATION.test(s.text) && re.test(s.text));
      if (!hit) continue;
      out.push({
        id: `x${out.length + 1}`,
        kind: "contradiction",
        category: "feature",
        topic: name,
        a: {
          message: first.message.index,
          speaker: first.message.speaker,
          quote:
            first.item.start !== undefined && first.item.end !== undefined
              ? sentenceAround(first.message.text, first.item.start, first.item.end)
              : first.item.quote ?? first.item.title,
        },
        b: { message: m.index, speaker: m.speaker, quote: hit.text },
        note: `Asked for earlier and ruled out later. One of the two has to go.`,
      });
      break;
    }
  }

  return out;
}

/**
 * Reopens the earlier side of every conflict so the review cannot present both
 * versions as settled. The question asks the client which one stands.
 */
export function applyConflicts(items: Item[], conflicts: Conflict[]): Item[] {
  if (!conflicts.length) return items;
  const next = [...items];
  for (const c of conflicts) {
    const key = norm(c.a.quote);
    const idx = next.findIndex(
      (i) => i.label === "confirmed" && (norm(i.quote ?? "") === key || norm(i.title) === norm(c.topic)),
    );
    if (idx === -1) continue;
    const item = next[idx];
    next[idx] = {
      ...item,
      label: "unclear",
      priority: 1,
      note:
        c.kind === "changed"
          ? `Stated again in message ${c.b.message} (${c.b.speaker}): "${c.b.quote}". The two cannot both stand.`
          : `Ruled out in message ${c.b.message} (${c.b.speaker}): "${c.b.quote}".`,
      question:
        c.kind === "changed"
          ? `You first said "${c.a.quote}" and later "${c.b.quote}". Which one is final?`
          : `You asked for ${c.topic.toLowerCase()} earlier and later wrote "${c.b.quote}". Is it in scope or not?`,
      message: item.message,
      speaker: item.speaker,
    };
  }
  return next;
}

/**
 * Drops the conflicts that no longer stand: once a point is confirmed (for
 * example by the client's answer), the pair is settled and should leave the panel.
 */
export function openConflicts(items: Item[], conflicts: Conflict[]): Conflict[] {
  const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return conflicts.filter((c) => {
    const a = flat(c.a.quote);
    return items.some((i) => {
      if (i.label === "confirmed" || !i.quote) return false;
      const q = flat(i.quote);
      return q.length > 1 && (a.includes(q) || q.includes(a));
    });
  });
}
