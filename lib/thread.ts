/**
 * Thread parsing. A client often sends one message, then changes their mind three
 * messages later. This splits a pasted conversation into messages with a speaker
 * and the character range each one covers, so every point in the review can be
 * attributed to the message that stated it.
 *
 * Runs in the browser. Nothing leaves the device.
 */
import type { Item } from "./types";

export interface ThreadMessage {
  /** 1-based position in the thread. */
  index: number;
  /** Name written in the thread, or "Unnamed" when the thread has no names. */
  speaker: string;
  /** Short label for the UI, for example "Priya, 9:15 PM". */
  label: string;
  time?: string;
  /** Body range in the full pasted text, so highlights and quotes line up. */
  start: number;
  end: number;
  text: string;
}

export interface ParsedThread {
  isThread: boolean;
  messages: ThreadMessage[];
  speakers: string[];
  /** The pasted text with header lines blanked out, same length, so analysis sees only what was said. */
  masked: string;
  note?: string;
}

/** Words that look like a "Name:" label but are field labels, not speakers. */
const FIELD_WORDS = new Set([
  "budget", "deadline", "note", "notes", "subject", "date", "time", "to", "cc", "bcc", "sent", "re", "fwd", "fw",
  "update", "updates", "status", "requirement", "requirements", "timeline", "scope", "payment", "payments", "hosting",
  "design", "content", "features", "feature", "deliverable", "deliverables", "question", "questions", "brief",
  "project", "hi", "hello", "hey", "thanks", "thank you", "regards", "best regards", "kind regards", "next steps",
  "action items", "summary", "agenda", "important", "ps", "p.s.", "attachment", "attachments", "links", "link",
  "address", "phone", "email", "name", "client", "team", "price", "quote", "cost", "estimate", "total", "about",
  "description", "details", "issue", "problem", "goal", "goals", "objective", "page", "pages", "product", "products",
  "hi priya", "hey there", "morning", "evening", "start", "end", "today", "tomorrow", "final", "draft",
]);

/** Turns "Priya Sharma <priya@client.com>" or a bare address into a readable name. */
export function cleanSpeaker(raw: string): string {
  let s = raw.trim().replace(/^["'<[(]+/, "").replace(/["'>\])]+$/, "").trim();
  const email = s.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
  if (email) {
    const named = s.replace(/<[^>]*>/g, " ").replace(email[0], " ").replace(/[()<>"]/g, " ").replace(/\s+/g, " ").trim();
    s = named || email[0].split("@")[0].replace(/[._-]+/g, " ");
  }
  s = s.replace(/\s+/g, " ").replace(/[,;:]+$/, "").trim();
  if (!s) return "Unnamed";
  return s
    .split(" ")
    .map((w) => (w.length > 2 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

function looksLikeName(raw: string): boolean {
  const s = raw.trim().replace(/[,;]+$/, "");
  if (!s || s.length > 40) return false;
  if (!/^[A-Za-z][\w.'’\-]*(?:\s+[A-Za-z][\w.'’\-]*){0,3}$/.test(s)) return false;
  if (FIELD_WORDS.has(s.toLowerCase())) return false;
  if (/^(?:and|or|but|the|a|an|is|are|was|were|will|can|we|i|you)$/i.test(s)) return false;
  return true;
}

interface Mark {
  /** Start of the header line. */
  lineStart: number;
  /** First character of the message body. */
  bodyStart: number;
  speaker: string;
  time?: string;
}

interface Line {
  start: number;
  end: number;
  s: string;
}

function toLines(text: string): Line[] {
  const out: Line[] = [];
  let off = 0;
  for (const s of text.split("\n")) {
    out.push({ start: off, end: off + s.length, s });
    off += s.length + 1;
  }
  return out;
}

function maskRange(chars: string[], from: number, to: number) {
  for (let i = from; i < to && i < chars.length; i++) if (chars[i] !== "\n") chars[i] = " ";
}

const EMAIL_HEADER = /^(?:to|cc|bcc|sent|date|subject|importance|priority)\s*:/i;

/**
 * Reads the pasted text and returns its messages. Recognises the shapes people
 * actually paste: a WhatsApp export, "Name (9:15 PM):", "Name:", email
 * "From:/Sent:/Subject:" blocks, "On ... wrote:" replies and "---" separators.
 */
export function parseThread(raw: string): ParsedThread {
  const text = raw.replace(/\r\n/g, "\n");
  const lines = toLines(text);

  // "Name: text" is only a message header when it happens more than once,
  // otherwise "Budget: 40,000" would become a speaker called Budget.
  let plainHeaderCount = 0;
  for (const { s } of lines) {
    const m = s.trim().match(/^([^:]{1,40}?)\s*:\s+\S/);
    if (m && looksLikeName(m[1])) plainHeaderCount++;
  }
  const allowPlain = plainHeaderCount >= 2;

  const marks: Mark[] = [];
  const maskRanges: Array<[number, number]> = [];
  let pendingSpeaker: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const { start, s } = lines[i];
    const t = s.trim();
    if (!t) continue;
    const prevBlank = i === 0 || !lines[i - 1].s.trim();
    const next = lines[i + 1];

    // WhatsApp export: [05/12/24, 9:15 PM] Priya: text
    let m = t.match(/^\[(\d{1,2}[/.]\d{1,2}[/.]\d{2,4}),?\s*([^\]]{1,24})\]\s*([^:]{1,40}?)\s*:\s?([\s\S]*)$/);
    if (m && looksLikeName(m[3])) {
      const rest = m[4];
      marks.push({ lineStart: start, bodyStart: start + (rest ? s.lastIndexOf(rest) : s.length + 1), speaker: cleanSpeaker(m[3]), time: m[2].trim() });
      continue;
    }
    // [9:15 PM] Priya: text
    m = t.match(/^\[(\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?)\]\s*([^:]{1,40}?)\s*:\s?([\s\S]*)$/);
    if (m && looksLikeName(m[2])) {
      const rest = m[3];
      marks.push({ lineStart: start, bodyStart: start + (rest ? s.lastIndexOf(rest) : s.length + 1), speaker: cleanSpeaker(m[2]), time: m[1].trim() });
      continue;
    }
    // Priya (9:15 PM): text
    m = t.match(/^([^:()\n]{1,40}?)\s*\((\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?[^)]{0,12})\)\s*:\s?([\s\S]*)$/);
    if (m && looksLikeName(m[1])) {
      const rest = m[3];
      marks.push({ lineStart: start, bodyStart: start + (rest ? s.lastIndexOf(rest) : s.length + 1), speaker: cleanSpeaker(m[1]), time: m[2].trim() });
      continue;
    }
    // Email block: From: Priya Sharma <priya@client.com>
    m = s.match(/^\s*From\s*:\s*(.+)$/i);
    if (m) {
      let j = i + 1;
      while (j < lines.length && (!lines[j].s.trim() || EMAIL_HEADER.test(lines[j].s.trim()))) j++;
      const bodyStart = j < lines.length ? lines[j].start : text.length;
      marks.push({ lineStart: start, bodyStart, speaker: cleanSpeaker(m[1]) });
      maskRanges.push([start, bodyStart]);
      i = j - 1;
      continue;
    }
    // Reply marker: On Mon, 5 Dec 2026 at 9:15 PM, Priya <priya@x.com> wrote:
    m = t.match(/^On\s+(.{4,200}?)\s+wrote\s*:\s*$/i);
    if (m) {
      const who = m[1].match(/([A-Z][\w.'’\-]*(?:\s+[A-Z][\w.'’\-]*){0,2}|[\w.+-]+@[\w-]+\.[\w.]+)\s*(?:<[^>]*>)?\s*$/);
      pendingSpeaker = who ? cleanSpeaker(who[1]) : null;
      maskRanges.push([start, lines[i].end]);
      continue;
    }
    // Separator: --- or ***
    if (/^[-_*=]{3,}$/.test(t)) {
      maskRanges.push([start, lines[i].end]);
      pendingSpeaker = null;
      continue;
    }
    // A name on its own line, followed by the message.
    if (next && next.s.trim() && prevBlank && t.length <= 30 && /^[A-Za-z][\w.'’\- ]*$/.test(t) && looksLikeName(t)) {
      marks.push({ lineStart: start, bodyStart: next.start, speaker: cleanSpeaker(t) });
      continue;
    }
    // Name: text
    if (allowPlain) {
      m = t.match(/^([^:]{1,40}?)\s*:\s+([\s\S]+)$/);
      if (m && looksLikeName(m[1])) {
        const rest = m[2];
        marks.push({ lineStart: start, bodyStart: start + s.lastIndexOf(rest), speaker: cleanSpeaker(m[1]) });
        continue;
      }
    }
    if (pendingSpeaker) {
      marks.push({ lineStart: start, bodyStart: start, speaker: pendingSpeaker });
      pendingSpeaker = null;
    }
  }

  marks.sort((a, b) => a.lineStart - b.lineStart);

  const messages: ThreadMessage[] = [];
  const push = (speaker: string, start: number, end: number, time?: string, label?: string) => {
    const body = text.slice(start, end);
    if (!body.trim()) return;
    const index = messages.length + 1;
    messages.push({ index, speaker, label: label ?? (time ? `${speaker}, ${time}` : speaker), time, start, end, text: body });
  };

  if (marks.length) {
    const first = marks[0].lineStart;
    if (text.slice(0, first).trim().length >= 20) push("Unnamed", 0, first, undefined, "Opening text");
    marks.forEach((mk, k) => {
      const end = k + 1 < marks.length ? marks[k + 1].lineStart : text.length;
      push(mk.speaker, mk.bodyStart, end, mk.time);
    });
  } else {
    // No headers: split on blank lines so a thread of replies still gets separate messages.
    const blocks: Array<{ start: number; end: number }> = [];
    let cur: { start: number; end: number } | null = null;
    for (const ln of lines) {
      if (ln.s.trim()) {
        if (!cur) cur = { start: ln.start, end: ln.end };
        else cur.end = ln.end;
      } else if (cur) {
        blocks.push(cur);
        cur = null;
      }
    }
    if (cur) blocks.push(cur);
    if (blocks.length >= 2) blocks.forEach((b, k) => push("Unnamed", b.start, b.end, undefined, `Part ${k + 1}`));
    else push("Unnamed", 0, text.length, undefined, "Request");
  }

  const chars = [...text];
  for (const mk of marks) maskRange(chars, mk.lineStart, mk.bodyStart);
  for (const [a, b] of maskRanges) maskRange(chars, a, b);
  const masked = chars.join("");

  const speakers = [...new Set(messages.map((m) => m.speaker).filter((s) => s !== "Unnamed"))];
  const isThread = messages.length >= 2;
  const note = isThread && speakers.length === 0 ? "No speaker names were found, so messages are split by paragraph." : undefined;
  return { isThread, messages, speakers, masked, note };
}

/** Attaches every quoted point to the message it came from. */
export function attributeItems(items: Item[], messages: ThreadMessage[]): Item[] {
  if (!messages.length) return items;
  return items.map((i) => {
    if (i.start === undefined || i.end === undefined) return i;
    const inside = messages.find((m) => m.start <= i.start! && i.end! <= m.end);
    const starts = inside ?? messages.find((m) => m.start <= i.start! && i.start! < m.end);
    if (!starts) return i;
    return { ...i, message: starts.index, speaker: starts.speaker };
  });
}
