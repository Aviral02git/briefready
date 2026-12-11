/**
 * Client answer link, round trip.
 *
 * The app puts its open questions into a link (in the URL fragment, so nothing
 * reaches a server). The client opens the link, answers in their own words, and
 * sends back a short code. Pasting that code here maps every answer to the
 * question it answers and marks that point Confirmed with the client's words as
 * the quote, so the readiness score moves up.
 *
 * No account, no server storage: the payload travels in the link and the code.
 */
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { analyze } from "./analyze";
import { SINGLE_VALUE_CATEGORIES, type Category, type Item } from "./types";

export interface AskQuestion {
  /** Item id in the review, so an answer can be mapped back to its point. */
  id: string;
  text: string;
  /** The wording the question is about, if any. */
  about?: string;
  topic: string;
}

export interface AskPayload {
  v: 1;
  title: string;
  questions: AskQuestion[];
}

export interface AnswerItem {
  id: string;
  answer: string;
}

export interface AnswerPayload {
  v: 1;
  title: string;
  answers: AnswerItem[];
}

function toB64u(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64u(code: string): Uint8Array | null {
  try {
    const clean = code.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) return null;
    const pad = clean.length % 4 ? "=".repeat(4 - (clean.length % 4)) : "";
    const bin = atob(clean + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function pack(value: unknown): string {
  return toB64u(deflateSync(strToU8(JSON.stringify(value)), { level: 9 }));
}

function unpack<T>(code: string): T | null {
  const raw = fromB64u(code);
  if (!raw) return null;
  try {
    return JSON.parse(strFromU8(inflateSync(raw))) as T;
  } catch {
    return null;
  }
}

/** Accepts a bare code, a link ending in #code, or a link with ?a=code. */
export function extractCode(input: string): string {
  const s = input.trim();
  if (!s) return "";
  const hash = s.lastIndexOf("#");
  if (hash >= 0) return s.slice(hash + 1).trim();
  const q = s.match(/[?&](?:a|ask|answers?)=([^&\s]+)/);
  if (q) return decodeURIComponent(q[1]);
  return s;
}

export function encodeAsk(payload: AskPayload): string {
  return pack({ v: 1, title: payload.title.slice(0, 90), questions: payload.questions.slice(0, 14) });
}

export function decodeAsk(input: string): AskPayload | null {
  const p = unpack<AskPayload>(extractCode(input));
  if (!p || p.v !== 1 || !Array.isArray(p.questions)) return null;
  const questions = p.questions.filter((q) => q && typeof q.id === "string" && typeof q.text === "string");
  if (!questions.length) return null;
  return { v: 1, title: typeof p.title === "string" ? p.title : "Project questions", questions };
}

export function encodeAnswers(payload: AnswerPayload): string {
  return pack({
    v: 1,
    title: payload.title.slice(0, 90),
    answers: payload.answers.filter((a) => a.answer.trim()).slice(0, 14).map((a) => ({ id: a.id, answer: a.answer.trim().slice(0, 1200) })),
  });
}

export function decodeAnswers(input: string): AnswerPayload | null {
  const p = unpack<AnswerPayload>(extractCode(input));
  if (!p || p.v !== 1 || !Array.isArray(p.answers)) return null;
  const answers = p.answers.filter((a) => a && typeof a.id === "string" && typeof a.answer === "string");
  if (!answers.length) return null;
  return { v: 1, title: typeof p.title === "string" ? p.title : "Project questions", answers };
}

/** Full link for the client. The questions travel in the fragment. */
export function buildAskLink(origin: string, payload: AskPayload): string {
  const base = origin.replace(/\/+$/, "");
  return `${base}/ask#${encodeAsk(payload)}`;
}

/** Questions for the link: one per open point, most important first. */
export function askQuestions(items: Item[], title: string): AskPayload {
  const open = items
    .filter((i) => i.label !== "confirmed" && i.question)
    .sort((a, b) => a.priority - b.priority)
    .slice(0, 12);
  return {
    v: 1,
    title: title.slice(0, 90),
    questions: open.map((i) => ({
      id: i.id,
      text: i.question!.slice(0, 300),
      about: i.quote,
      topic: i.title.replace(/^(?:Budget|Timing|Requirement|Technology|Platform|Context|Client|Builder):\s*/i, "").slice(0, 60),
    })),
  };
}

const NON_ANSWER = /^(?:not sure|unsure|no idea|dont know|don't know|dk|n\/?a|na|none|nothing|same|whatever|you decide|you choose|tbd|to be decided|later|-|\.)$/i;

const TITLES: Partial<Record<Category, string>> = {
  budget: "Budget",
  timeline: "Deadline",
  technology: "Platform and tools",
  scope: "Scope",
  feature: "Features",
  deliverable: "Deliverable",
  design: "Design direction",
  content: "Content and assets",
  responsibility: "Responsibilities",
  acceptance: "Definition of done",
  revisions: "Revisions",
  hosting: "Hosting and upkeep",
  payment: "Payment terms",
  audience: "Audience",
  constraint: "Requirements",
  quality: "Quality bar",
};

export interface ApplyResult {
  items: Item[];
  answered: number;
  skipped: number;
  extra: number;
  /** Question ids that were applied, for a per-question receipt. */
  applied: string[];
}

/**
 * Applies the client's answers to the review. Each answered point becomes a
 * confirmed item whose quote is the client's own answer; the open point it
 * replaces is removed. Anything else the answer states (a budget, a date, a
 * platform) is added as its own confirmed point.
 */
const TITLE_SUFFIX = /\s+(?:not listed|not stated|not chosen|not described|not covered|not shared|not decided|not settled)$/i;

/** A readable title for a point the client has now settled. */
function cleanTitle(title: string): string {
  return title
    .replace(/^No\s+/i, "")
    .replace(/\s+is vague$/i, "")
    .replace(TITLE_SUFFIX, "")
    .trim();
}

const normTitle = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Applies the client's answers to the review. Each answered point keeps its
 * place and becomes Confirmed, quoting the client's own words; the open version
 * it replaces is removed. Anything else the answer states (a budget, a date, a
 * platform) is added as its own confirmed point.
 */
export function applyAnswers(items: Item[], payload: AnswerPayload): ApplyResult {
  const byId = new Map(items.map((i) => [i.id, i]));
  const replacements: Item[] = [];
  const settled = new Set<Category>();
  const applied: string[] = [];
  const handled = new Set<string>();
  let skipped = 0;
  let extra = 0;
  let n = 0;

  for (const a of payload.answers) {
    const target = byId.get(a.id);
    const answer = a.answer.trim();
    if (!target || !answer) {
      skipped++;
      continue;
    }
    handled.add(target.id);
    if (NON_ANSWER.test(answer) || answer.length < 2) {
      replacements.push({
        ...target,
        note: `The client replied "${answer}", which does not settle it. Worth asking again with a concrete example.`,
      });
      skipped++;
      continue;
    }
    applied.push(a.id);
    settled.add(target.category);
    const stated = analyze(answer).filter((f) => f.label === "confirmed" && f.category !== "other");
    const same = stated.find((f) => f.category === target.category);
    replacements.push({
      ...target,
      label: "confirmed",
      title: (same?.title ?? cleanTitle(target.title) ?? TITLES[target.category] ?? target.title).slice(0, 90),
      quote: answer.slice(0, 400),
      note: "The client answered this question in their own words.",
      source: "client",
      answeredQuestion: target.id,
      question: undefined,
      previous: undefined,
    });
    for (const f of stated) {
      if (f.category === target.category) continue;
      if (replacements.some((x) => x.category === f.category)) continue;
      settled.add(f.category);
      extra++;
      replacements.push({
        id: `${target.id}:${f.category}:${++n}`,
        label: "confirmed",
        category: f.category,
        title: f.title.slice(0, 90),
        quote: f.quote ? answer.slice(f.start, f.end) : undefined,
        note: "Stated in the client's answer.",
        priority: f.priority,
        source: "client",
        answeredQuestion: target.id,
      });
    }
  }

  const out: Item[] = [];
  for (const i of items) {
    if (handled.has(i.id)) continue;
    // Another open point in a decision area the client has now settled is closed by that answer.
    if (i.label !== "confirmed" && settled.has(i.category) && replacements.some((x) => x.category === i.category)) continue;
    // A single-value decision the client has just answered replaces the older value of the same topic.
    const duplicate =
      SINGLE_VALUE_CATEGORIES.includes(i.category) &&
      replacements.some((x) => x.id !== i.id && x.category === i.category && normTitle(x.title) === normTitle(i.title));
    if (duplicate) continue;
    out.push(i);
  }

  return { items: [...out, ...replacements], answered: applied.length, skipped, extra, applied };
}
