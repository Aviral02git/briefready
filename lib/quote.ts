/**
 * Quote verification. Every confirmed or unclear item must point at a phrase that
 * really exists in the pasted request. This is the guard that keeps a model guess
 * from being shown as a fact.
 */

const WS = /\s+/g;

/** Curly quotes, dashes and ellipses the model may substitute. One char for one char, so offsets stay exact. */
function punct(s: string): string {
  return s
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2012\u2013\u2014\u2015]/g, "-")
    .replace(/\u2026/g, ".");
}

function normalizeWithMap(text: string): { norm: string; map: number[] } {
  const chars: string[] = [];
  const map: number[] = [];
  let prevSpace = true;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const isSpace = /\s/.test(ch);
    if (isSpace) {
      if (!prevSpace) {
        chars.push(" ");
        map.push(i);
      }
      prevSpace = true;
    } else {
      chars.push(punct(ch).toLowerCase());
      map.push(i);
      prevSpace = false;
    }
  }
  return { norm: chars.join(""), map };
}

export interface QuoteMatch {
  start: number;
  end: number;
  quote: string;
}

/** Finds `quote` inside `text` ignoring case and whitespace differences. Returns the exact original slice. */
export function locateQuote(text: string, quote: string): QuoteMatch | null {
  const q = punct(quote.replace(WS, " ").trim().toLowerCase());
  if (q.length < 2) return null;
  const { norm, map } = normalizeWithMap(text);
  const idx = norm.indexOf(q);
  if (idx === -1) return null;
  const start = map[idx];
  const end = map[idx + q.length - 1] + 1;
  return { start, end, quote: text.slice(start, end) };
}

export function isVerifiedQuote(text: string, quote: string | undefined): boolean {
  return !!quote && locateQuote(text, quote) !== null;
}

export function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}
