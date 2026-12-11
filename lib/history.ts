/**
 * Brief history. Every review is kept in this browser, so a past request can be
 * reopened, compared against and deleted, in the same way a chat list works.
 * No account, no server: local storage only.
 */
import type { Conflict } from "./conflicts";
import type { ThreadMessage } from "./thread";
import type { Item, Outputs } from "./types";

export const HISTORY_KEY = "briefready:history:v1";
export const HISTORY_LIMIT = 20;

export interface ThreadSnapshot {
  isThread: boolean;
  messages: ThreadMessage[];
  note?: string;
}

export interface BriefRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  /** The request exactly as pasted. */
  text: string;
  items: Item[];
  outputs: Outputs | null;
  mode: "single" | "thread";
  thread?: ThreadSnapshot;
  conflicts?: Conflict[];
  /** Readiness at the time it was saved, so the list can show progress. */
  readiness: number;
}

type Store = Pick<Storage, "getItem" | "setItem">;

function read(store: Store): BriefRecord[] {
  try {
    const raw = store.getItem(HISTORY_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((r): r is BriefRecord => !!r && typeof r.id === "string" && typeof r.text === "string" && Array.isArray(r.items));
  } catch {
    return [];
  }
}

function write(store: Store, list: BriefRecord[]): BriefRecord[] {
  const trimmed = [...list].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, HISTORY_LIMIT);
  try {
    store.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    /* storage full or blocked: the session still works, history just does not persist */
  }
  return trimmed;
}

/** Newest first. */
export function listBriefs(store: Store): BriefRecord[] {
  return read(store).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveBrief(store: Store, record: BriefRecord): BriefRecord[] {
  const list = read(store).filter((r) => r.id !== record.id);
  return write(store, [{ ...record, updatedAt: Date.now() }, ...list]);
}

export function deleteBrief(store: Store, id: string): BriefRecord[] {
  return write(store, read(store).filter((r) => r.id !== id));
}

/** A short name for a saved request: its first line, trimmed. */
export function titleOf(text: string): string {
  const first = text
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.length > 2 && !/^[-_*=]{3,}$/.test(l) && !/^(?:from|to|sent|subject|date|cc|bcc)\s*:/i.test(l));
  const base = (first ?? text).replace(/^\[[^\]]{1,24}\]\s*/, "").replace(/^[^:]{1,40}:\s*/, "");
  const clean = base.replace(/\s+/g, " ").trim();
  if (!clean) return "Untitled request";
  return clean.length > 64 ? `${clean.slice(0, 61).trimEnd()}...` : clean;
}

export function newId(): string {
  return `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
