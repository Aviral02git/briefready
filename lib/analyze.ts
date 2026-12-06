import { BRAND_REFERENCE, BRAND_REFERENCE_CAPS, DELIVERABLES, FEATURES, NUMBER_WORDS, TECH, VAGUE_TERMS } from "./lexicon";
import { overlaps } from "./quote";
import type { Category, Item, Label, Priority } from "./types";

const MONTH =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const WEEKDAY = "(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?";
const NUM = "(?:\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|fifty)";

interface Hit {
  start: number;
  end: number;
  quote: string;
}

function* matches(text: string, re: RegExp): Generator<Hit & { m: RegExpExecArray }> {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  let m: RegExpExecArray | null;
  while ((m = g.exec(text)) !== null) {
    if (m[0].length === 0) {
      g.lastIndex++;
      continue;
    }
    yield { start: m.index, end: m.index + m[0].length, quote: m[0], m };
  }
}

function trimClause(text: string, start: number, end: number): Hit {
  // Cut at sentence punctuation, keep it short and readable.
  let e = end;
  const slice = text.slice(start, end);
  const cut = slice.search(/[.;!?\n]/);
  if (cut > 0) e = start + cut;
  while (e > start && /[\s,:-]/.test(text[e - 1])) e--;
  return { start, end: e, quote: text.slice(start, e) };
}

function toNumber(w: string): number | null {
  if (/^\d+$/.test(w)) return parseInt(w, 10);
  const n = NUMBER_WORDS[w.toLowerCase()];
  return n ?? null;
}

const MONTH_NUM: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

function daysInMonth(month: number, year: number | null): number {
  if (month === 2) {
    if (year === null) return 29; // no year given: allow leap day
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** True when a quoted date cannot exist on the calendar ("31 February 2027"). */
export function impossibleDate(quote: string): boolean {
  let m = quote.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]+)\b(?:\s*,?\s*(\d{4}))?/i);
  if (m && MONTH_NUM[m[2].toLowerCase()]) {
    const day = parseInt(m[1], 10);
    const month = MONTH_NUM[m[2].toLowerCase()];
    const year = m[3] ? parseInt(m[3], 10) : null;
    if (day < 1 || day > daysInMonth(month, year)) return true;
  }
  m = quote.match(/\b([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:\s*,?\s*(\d{4}))?/i);
  if (m && MONTH_NUM[m[1].toLowerCase()]) {
    const month = MONTH_NUM[m[1].toLowerCase()];
    const day = parseInt(m[2], 10);
    const year = m[3] ? parseInt(m[3], 10) : null;
    if (day < 1 || day > daysInMonth(month, year)) return true;
  }
  const n = quote.match(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})\b/);
  if (n) {
    const a = parseInt(n[1], 10);
    const b = parseInt(n[2], 10);
    let year = parseInt(n[3], 10);
    if (year < 100) year += 2000;
    const validDM = b >= 1 && b <= 12 && a >= 1 && a <= daysInMonth(b, year);
    const validMD = a >= 1 && a <= 12 && b >= 1 && b <= daysInMonth(a, year);
    if (!validDM && !validMD) return true;
  }
  return false;
}

/** Clause-level negation right before a feature ("without a blog or contact form", "no blog"). */
function negatedClause(text: string, start: number): RegExpMatchArray | null {
  const before = text.slice(Math.max(0, start - 60), start);
  return before.match(/\b(?:without|no|except|excluding|exclude[sd]?|not|don't|do not|free of|instead of|but not)\b[\w\s,()]*$/i);
}

class Collector {
  items: Item[] = [];
  private n = 0;
  constructor(private text: string) {}

  add(
    label: Label,
    category: Category,
    title: string,
    note: string,
    opts: { hit?: Hit; question?: string; priority?: Priority } = {},
  ): Item {
    const item: Item = {
      id: `r${++this.n}`,
      label,
      category,
      title,
      note,
      priority: opts.priority ?? 2,
      source: "rules",
    };
    if (opts.hit) {
      item.quote = this.text.slice(opts.hit.start, opts.hit.end);
      item.start = opts.hit.start;
      item.end = opts.hit.end;
    }
    if (opts.question) item.question = opts.question;
    this.items.push(item);
    return item;
  }

  overlapsAny(h: Hit, filter: (i: Item) => boolean): boolean {
    return this.items.some(
      (i) => i.start !== undefined && i.end !== undefined && filter(i) && overlaps(h.start, h.end, i.start, i.end),
    );
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function analyze(rawText: string): Item[] {
  const text = rawText.replace(/\r\n/g, "\n");
  const c = new Collector(text);

  // ---- Vague wording first, so later rules can avoid confirming vague clauses.
  const seenVague = new Set<string>();
  for (const v of VAGUE_TERMS) {
    for (const h of matches(text, v.re)) {
      const key = h.quote.toLowerCase();
      if (seenVague.has(key)) continue;
      if (c.overlapsAny(h, (i) => i.label === "unclear")) continue;
      seenVague.add(key);
      c.add("unclear", v.category, `"${h.quote}" is vague`, v.note, {
        hit: h,
        question: v.question(h.quote),
        priority: v.priority,
      });
    }
  }
  for (const h of matches(text, BRAND_REFERENCE)) {
    const key = h.quote.toLowerCase();
    if (seenVague.has(key)) continue;
    seenVague.add(key);
    c.add(
      "unclear",
      "scope",
      `Reference to another product: "${h.quote}"`,
      "Naming a product does not say which parts to copy: look, features, flow or business model.",
      {
        hit: h,
        question: `You mentioned "${h.quote}". Which specific parts should we match (look, features, user flow)? Please list the top 3.`,
        priority: 1,
      },
    );
  }
  for (const h of matches(text, BRAND_REFERENCE_CAPS)) {
    const key = h.quote.toLowerCase();
    if (seenVague.has(key)) continue;
    seenVague.add(key);
    c.add(
      "unclear",
      "scope",
      `Reference to another product: "${h.quote}"`,
      "Naming a product does not say which parts to copy: look, features, flow or business model.",
      {
        hit: h,
        question: `You mentioned "${h.quote}". Which specific parts should we match (look, features, user flow)? Please list the top 3.`,
        priority: 1,
      },
    );
  }

  // ---- Deliverables (first match per kind).
  const delivKinds: string[] = [];
  const delivered = new Set<string>();
  for (const d of DELIVERABLES) {
    const first = [...matches(text, d.re)][0];
    if (!first) continue;
    // "online store" also contains "store"; do not double count web-app words inside an ecommerce phrase.
    if (d.key === "web-app" && delivered.has("ecommerce")) continue;
    // A generic word ("app") already consumed by a specific phrase ("mobile app", "web app") is not a second deliverable.
    if (c.overlapsAny(first, (i) => i.category === "deliverable")) continue;
    delivered.add(d.key);
    delivKinds.push(...d.topics);
    c.add("confirmed", "deliverable", d.name, "Named as something to build or deliver.", {
      hit: first,
      priority: 1,
    });
  }

  // ---- Features.
  const featureKeys = new Set<string>();
  const excludedFeatures: string[] = [];
  for (const f of FEATURES) {
    const first = [...matches(text, f.re)][0];
    if (!first) continue;
    // A feature the client ruled out is an exclusion, not a confirmed feature.
    const neg = negatedClause(text, first.start);
    if (neg) {
      excludedFeatures.push(f.key);
      const tail = text.slice(first.end);
      const stop = tail.search(/[.;!?\n]/);
      const clauseEnd = stop >= 0 ? first.end + stop : text.length;
      const h = trimClause(text, first.start - neg[0].length, clauseEnd);
      if (/\b(?:maybe|later|phase\s*\w*|future|for now|not yet)\b/i.test(h.quote)) {
        c.add("unclear", "scope", `Possibly excluded: ${f.name}`, "The wording excludes it, but hints it may only be for now.", {
          hit: h,
          question: `You said \"${h.quote}\". Is ${f.name.toLowerCase()} out of scope completely, or only for the first version?`,
          priority: 2,
        });
      } else {
        c.add("confirmed", "constraint", `Excludes: ${f.name}`, "Explicitly ruled out of the work.", { hit: h, priority: 2 });
      }
      continue;
    }
    // Do not confirm a feature that sits inside a vague phrase.
    if (c.overlapsAny(first, (i) => i.label === "unclear")) continue;
    featureKeys.add(f.key);
    c.add("confirmed", "feature", f.name, "Asked for explicitly.", { hit: first, priority: 2 });
  }

  // ---- Things users must be able to do ("members book classes and track workouts").
  const actionRe =
    /\b(?:to|can|able to|should be able to|lets?|let (?:users|members|customers|clients|people|them)|allow(?:s|ing)? (?:users|members|customers|clients|people|them) to)\s+(?:book|track|order|pay|upload|download|share|rate|review|chat|search|browse|buy|sell|schedule|register|sign up|log in|message|compare|save|manage|view|read|apply|donate|subscribe|vote|submit)\b[^.;!?\n,]{2,50}/gi;
  for (const h0 of matches(text, actionRe)) {
    const h = trimClause(text, h0.start, h0.end);
    if (c.overlapsAny(h, (i) => i.label === "unclear")) continue;
    c.add("confirmed", "feature", `Users can: ${h.quote.replace(/^(?:to|can|able to|should be able to|lets?|let \w+|allow\w* \w+ to)\s+/i, "")}`, "A user action was asked for explicitly.", { hit: h, priority: 2 });
  }

  // ---- Technology and platform.
  const techNames: string[] = [];
  for (const t of TECH) {
    const first = [...matches(text, t.re)][0];
    if (!first) continue;
    techNames.push(t.name);
    c.add("confirmed", "technology", `Technology: ${t.name}`, "Named by the client.", { hit: first, priority: 2 });
  }
  for (const h of matches(text, /\b(?:android|ios|iphone|ipad|windows|macos|linux)\b/i)) {
    const name = h.quote.toLowerCase() === "ios" ? "iOS" : cap(h.quote.toLowerCase());
    if (c.items.some((i) => i.title === `Platform: ${name}`)) continue;
    techNames.push(name);
    c.add("confirmed", "technology", `Platform: ${name}`, "Named by the client.", { hit: h, priority: 2 });
  }

  // ---- Counts.
  const countRe = new RegExp(
    `\\b(${NUM})(?:\\s*-\\s*|\\s+)(?:(?:new|different|custom|extra|main|separate)\\s+)?(pages?|screens?|sections?|products?|languages?|logo (?:concepts?|options?|variations?)|concepts?|revisions?|rounds? of (?:revisions?|changes|feedback|edits)|posts?|videos?|users?|roles?|templates?|variations?|options?|articles?|blog posts?|items?|categories|integrations?|reels?|seconds?|minutes?)\\b`,
    "gi",
  );
  const seenCount = new Set<string>();
  for (const h of matches(text, countRe)) {
    const n = toNumber(h.m[1]);
    if (n === null) continue;
    if (/^(?:a|an)$/i.test(h.m[1])) continue; // "a page" is not a count worth listing
    if (c.overlapsAny(h, (i) => i.label === "unclear")) continue;
    const noun = h.m[2].toLowerCase();
    // An approximate count ("around 5 pages") is not settled scope.
    if (/(?:around|about|approx(?:imately)?|roughly|almost|nearly|~|lagbhag)\s*$/i.test(text.slice(Math.max(0, h.start - 40), h.start))) {
      c.add("unclear", "scope", `About ${h.m[1]} ${noun}`, "An approximate count was given, not a fixed one, and the items themselves are not named.", {
        hit: h,
        question: `You said about ${h.m[1]} ${noun}. Which ${noun} exactly are must-haves, and is the count fixed or a guess?`,
        priority: 2,
      });
      continue;
    }
    const isRev = /revision|round/.test(noun);
    const key = `${n} ${noun}`;
    if (seenCount.has(key)) continue;
    seenCount.add(key);
    c.add(
      "confirmed",
      isRev ? "revisions" : "scope",
      `${n} ${noun}`,
      isRev ? "Revision allowance stated." : "A number stated for the scope.",
      { hit: h, priority: isRev ? 3 : 2 },
    );
  }

  // ---- Timeline.
  const timelinePatterns: RegExp[] = [
    new RegExp(`\\b(?:by|before|until|due(?: on)?|on|deadline(?: is| of)?|launch(?:ing)?(?: on)?|live by|ready by)\\s+(?:the\\s+)?(?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b(?:\\s*,?\\s*\\d{4})?|${MONTH}\\b\\s+\\d{1,2}(?:st|nd|rd|th)?(?:\\s*,?\\s*\\d{4})?)`, "gi"),
    /\b\d{4}-\d{2}-\d{2}\b/g,
    /\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b/g,
    new RegExp(`\\b(?:within|in|over the next|in the next|after)\\s+${NUM}(?:\\s*-\\s*|\\s+)(?:to\\s+${NUM}\\s+)?(?:business\\s+)?(?:hours?|days?|weeks?|months?)\\b`, "gi"),
    new RegExp(`\\b(?:by|before|until|on|this|next|coming)\\s+${WEEKDAY}\\b`, "gi"),
    /\b(?:by |before |at )?(?:the )?end of (?:the |this |next )?(?:day|week|month|quarter|year)\b/gi,
    /\bby (?:tomorrow|tonight|today)\b/gi,
    /\b(?:by |before |in )?(?:the )?(?:next|this|coming) (?:week|month|quarter|year)\b/gi,
    /\b(?:agle?|agla|agli|is)\s+(?:haft[ae]|mahin[ae]|saal)(?:\s+(?:tak|mein|me))?\b/gi,
    /\b(?:by|before|until|around|after)\s+(?:diwali|holi|eid(?:[\s-]*ul?[\s-]*(?:fitr|adha|azha))?|bakrid|christmas|x[- ]?mas|new year(?:'?s)?(?: eve)?|navratri?|dussehra|dussera|dasara|rakhi|raksha\s+bandhan|pongal|onam|ganesh\s+chaturthi|independence day|republic day|black friday|valentine'?s day)\b/gi,
  ];
  const seenTime = new Set<string>();
  for (const re of timelinePatterns) {
    for (const h of matches(text, re)) {
      if (c.overlapsAny(h, (i) => i.category === "timeline")) continue;
      const k = h.quote.toLowerCase();
      if (seenTime.has(k)) continue;
      seenTime.add(k);
      const relative = /next|this|coming|tomorrow|tonight|today|end of|within|in \w+ (?:days?|weeks?|months?)|agle?|agla|agli|is (?:haft[ae]|mahin[ae])|diwali|holi|eid|bakrid|christmas|x[- ]?mas|new year|navratri?|dussehra|dussera|dasara|rakhi|raksha bandhan|pongal|onam|chaturthi|independence day|republic day|black friday|valentine/i.test(h.quote);
      if (impossibleDate(h.quote)) {
        c.add("unclear", "timeline", `Timing: ${h.quote.trim()}`, "This date does not exist on the calendar, so it cannot be the confirmed deadline.", {
          hit: h,
          question: `You wrote \"${h.quote.trim()}\", which is not a real calendar date. Which date did you mean?`,
          priority: 1,
        });
        continue;
      }
      c.add(
        "confirmed",
        "timeline",
        `Timing: ${h.quote.trim()}`,
        relative
          ? "A date was given, but relative to when the request was written. Worth restating as a calendar date."
          : "A date was stated.",
        { hit: h, priority: 1 },
      );
    }
  }

  // ---- Budget.
  const budgetPatterns: RegExp[] = [
    /\b\d[\d,]*(?:\.\d+)?(?:\s?(?:k|lakhs?|lacs?|thousand)\b)?\s*(?:-|–|—|to|se)\s*\d[\d,]*(?:\.\d+)?\s?(?:₹|rs\.?|inr|k|lakhs?|lacs?|crores?|m|million|rupees?|rupay|rupyee|dollars|usd|eur|euros|bucks)\b/gi,
    /(?:₹|rs\.?|inr|\$|usd|eur|€|£)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|lakhs?|lacs?|m|million|crores?|thousand)\b)?/gi,
    /\b\d[\d,]*(?:\.\d+)?(?:\s?(?:k|lakhs?|lacs?|thousand)\b)?\s?(?:rupees?|rupay|rupyee|dollars|usd|inr|eur|euros|bucks)\b/gi,
    /\b\d[\d,]*(?:\.\d+)?\s?(?:k|lakhs?|lacs?|thousand)\s*(?:tak|max(?:imum)?)\b/gi,
  ];
  for (const re of budgetPatterns) {
    for (const h of matches(text, re)) {
      if (c.overlapsAny(h, (i) => i.category === "budget")) continue;
      // Bind the amount to its context: a past cost, a negation or an undecided budget is not a confirmed budget.
      const before = text.slice(Math.max(0, h.start - 90), h.start);
      const sentStart = Math.max(0, ...[".", "!", "?", "\n"].map((p) => text.lastIndexOf(p, h.start - 1) + 1));
      let sentEnd = text.length;
      for (const p of [".", "!", "?", "\n"]) {
        const i = text.indexOf(p, h.end);
        if (i >= 0) sentEnd = Math.min(sentEnd, i + 1);
      }
      const sentence = text.slice(sentStart, sentEnd);
      const negated = /(?:\bnot\b|\bnever\b|n't)\s*$/i.test(before);
      const historical =
        /\b(?:old|previous|earlier|existing|former|last)\s+(?:website|site|app|logo|project|one|version)\b/i.test(before) ||
        /\b(?:cost|paid|spent|charge[sd]?|quoted?)\b[\w\s]*$/i.test(before);
      const undecided =
        /\b(?:not decided|undecided|not fixed|not final|to be decided|tbd)\b/i.test(sentence) &&
        !/\b(?:tak|max(?:imum)?|under|up\s*to|upto|at most)\b/i.test(h.quote);
      if (negated || historical || undecided) {
        c.add("unclear", "budget", `Amount mentioned: ${h.quote.trim()}`, "This amount reads as a past cost, a negation or an example, not the confirmed budget for this project.", {
          hit: h,
          question: `You mentioned \"${h.quote.trim()}\". Is that the budget for this project, or something else (for example a past cost)?`,
          priority: 1,
        });
        continue;
      }
      c.add("confirmed", "budget", `Budget: ${h.quote.trim()}`, "An amount was stated.", { hit: h, priority: 1 });
    }
  }

  // ---- Constraints ("must", "only", "without"...). Skip clauses that contain vague wording.
  const constraintRe =
    /\b(?:must not|must|should not|shouldn't|should|needs? to|has to|have to|required to|cannot|can't|no more than|at most|at least|only|without|do not|don't)\b[^.;!?\n]{3,90}/gi;
  for (const h0 of matches(text, constraintRe)) {
    const h = trimClause(text, h0.start, h0.end);
    if (h.quote.length < 8) continue;
    if (c.overlapsAny(h, (i) => i.label === "unclear")) continue;
    if (c.overlapsAny(h, (i) => i.category === "constraint")) continue;
    c.add("confirmed", "constraint", `Requirement: ${h.quote}`, "Stated as a rule the work must follow.", {
      hit: h,
      priority: 2,
    });
  }

  // ---- Responsibilities and assets.
  const respPatterns: Array<{ re: RegExp; who: string }> = [
    {
      re: /\b(?:i|we|my team|our team|the client)(?:'ll|\s+(?:will|can|shall|am going to|are going to))\s+(?:provide|supply|send|share|give|write|handle|manage|take care of|host|pay|review|approve|deliver)\b[^.;!?\n]{0,60}/gi,
      who: "Client",
    },
    {
      re: /\byou(?:'ll|\s+(?:will|should|need to|must|have to|can))\s+(?:handle|manage|take care of|provide|deliver|host|write|design|build|set up|test|deploy|maintain)\b[^.;!?\n]{0,60}/gi,
      who: "Builder",
    },
    {
      re: /\b(?:i|we)\s+(?:already\s+)?have\s+(?:the\s+|a\s+|our\s+|my\s+)?(?:logo|content|copy|images|photos|brand(?:ing)?|domain|hosting|designs?|figma|wireframes?|text|data|videos?|products?)\b[^.;!?\n]{0,40}/gi,
      who: "Client already has",
    },
  ];
  for (const { re, who } of respPatterns) {
    for (const h0 of matches(text, re)) {
      const h = trimClause(text, h0.start, h0.end);
      if (c.overlapsAny(h, (i) => i.label === "unclear")) continue;
      c.add("confirmed", "responsibility", `${who}: ${h.quote.replace(/^(?:i|we|you|my team|our team|the client)(?:'ll)?\s*/i, "")}`, "Who does what was stated.", {
        hit: h,
        priority: 2,
      });
    }
  }

  // ---- Contact details and links shared in the request.
  for (const h of matches(text, /[\w.+-]+@[\w-]+\.[\w.]{2,}/g)) {
    c.add("confirmed", "other", `Email shared: ${h.quote}`, "A contact email appears in the request.", { hit: h, priority: 3 });
  }
  for (const h of matches(text, /\+?\d[\d\s()-]{8,16}\d/g)) {
    const digits = h.quote.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 13) continue;
    if (c.overlapsAny(h, (i) => i.label === "unclear" || i.category === "budget" || i.category === "timeline")) continue;
    c.add("confirmed", "other", `Phone shared: ${h.quote.trim()}`, "A phone number appears in the request.", { hit: h, priority: 3 });
  }
  for (const h of matches(text, /https?:\/\/[^\s)"]+|\bwww\.[\w-]+\.[a-z]{2,}[^\s)"]*/gi)) {
    if (c.overlapsAny(h, (i) => i.label === "unclear")) continue;
    c.add("confirmed", "other", `Link shared: ${h.quote}`, "A link appears in the request.", { hit: h, priority: 3 });
  }

  // ---- Audience / business context.
  const audiencePatterns: RegExp[] = [
    /\bfor\s+(?:my|our|a|an|the)\s+(?:[a-z]+\s+){0,2}(?:business|company|startup|restaurant|shop|store|brand|clinic|school|college|gym|agency|ngo|salon|caf[eé]|hotel|firm|studio|shopfront|bakery|boutique|bar|pub|spa|practice|consultancy|institute|academy|foundation|nonprofit|shop|class(?:es)?|course|event|wedding|podcast|channel|community)\b/gi,
    /\b(?:i|we)\s+(?:run|own|manage|started|founded|work (?:at|for|in))\s+(?:a|an|the|my|our)?\s*(?:(?!and\b|but\b|need\b|want\b|looking\b)[a-z-]+\s+){0,2}(?!and\b|but\b|need\b|want\b|looking\b)[a-z-]+\b/gi,
    /\b(?:we are|we're|i am|i'm)\s+an?\s+(?:(?!and\b|but\b|looking\b)[\w-]+\s+){0,2}(?:ngo|startup|company|agency|clinic|business|brand|school|college|firm|studio|shop|store|restaurant|team|nonprofit|charity|organi[sz]ation)\b/gi,
    /\btarget(?:ing)?\s+(?:audience|customers|users|market)\b[^.;!?\n]{0,50}/gi,
    /\b(?:our|my)\s+(?:customers|users|clients|students|members|patients)\s+(?:are|will be)\b[^.;!?\n]{0,50}/gi,
  ];
  for (const re of audiencePatterns) {
    for (const h0 of matches(text, re)) {
      const h = trimClause(text, h0.start, h0.end);
      if (c.overlapsAny(h, (i) => i.category === "audience")) continue;
      c.add("confirmed", "audience", `Context: ${h.quote}`, "Who it is for or what business it serves.", { hit: h, priority: 2 });
    }
  }

  // ---- Missing decisions.
  addMissing(text, c, { delivKinds, featureKeys, techNames, excludedFeatures });

  return c.items;
}

interface Ctx {
  delivKinds: string[];
  featureKeys: Set<string>;
  techNames: string[];
  excludedFeatures: string[];
}

function addMissing(text: string, c: Collector, ctx: Ctx) {
  const has = (cat: Category, label: Label = "confirmed") => c.items.some((i) => i.category === cat && i.label === label);
  const mentions = (re: RegExp) => re.test(text);
  const hasDeliverable = has("deliverable");
  const unclearIn = (cat: Category) => c.items.some((i) => i.category === cat && i.label === "unclear");
  const kinds = new Set(ctx.delivKinds);
  const m = (cat: Category, title: string, why: string, question: string, priority: Priority) =>
    c.add("missing", cat, title, why, { question, priority });

  if (!hasDeliverable) {
    m("deliverable", "What exactly should be delivered", "The request does not name a clear thing to build, such as a website, app, logo or report.", "What is the final thing you want delivered (for example a website, an app, a logo, a report)?", 1);
  }

  const settledScope =
    ctx.featureKeys.size >= 2 || c.items.some((i) => i.category === "scope" && i.label === "confirmed");
  if (hasDeliverable && !settledScope) {
    m("scope", "Pages, screens or features not listed", "Only the type of deliverable is named. Nothing says what it must contain.", "Which pages, screens or features are must-haves for the first version, and which can wait?", 1);
  }

  if (!has("timeline")) {
    m("timeline", "No deadline", unclearIn("timeline") ? "Only urgency words were used. No date is given." : "No date or time frame appears in the request.", "What is the deadline, and is it fixed (an event or launch) or flexible?", 1);
  }

  if (!has("budget")) {
    m("budget", "No budget", unclearIn("budget") ? "Only a price feeling was given, not an amount." : "No amount or range appears in the request.", "What is your budget, or the maximum you can spend?", 1);
  }

  if (!mentions(/\b(?:goal|objective|success|kpi|metrics?|so that|in order to|the aim|purpose|to (?:increase|reduce|get|help|let|allow|sell|attract|generate)|acceptance|done when|definition of done)\b/i)) {
    m("acceptance", "No definition of done", "Nothing says how you will both know it is finished and working.", "How will we know it is done and successful? For example, a list of outcomes you will check before approving.", 1);
  }

  if (kinds.has("app") && !kinds.has("mobile") && !mentions(/\b(?:ios|android|web app|web application|browser|responsive|pwa|progressive web|cross-platform|both platforms|website)\b/i)) {
    m("technology", "App platform not chosen", "An app was requested without saying whether it is a web app, a mobile app, or both. That choice changes the whole build.", "Should this be a web app (runs in the browser), a mobile app (iOS/Android), or both?", 1);
  }

  const needsPlatform = ["website", "webapp", "ecommerce", "backend", "data", "mobile"].some((k) => kinds.has(k));
  if (needsPlatform && !has("technology")) {
    if (kinds.has("mobile") && !mentions(/\b(?:ios|android|cross-platform|both platforms)\b/i)) {
      m("technology", "Mobile platforms not chosen", "A mobile app was requested without saying iOS, Android or both.", "Should the app run on iOS, Android, or both?", 1);
    } else if (!kinds.has("mobile")) {
      m("technology", "Platform or tools not chosen", "No platform, framework or tool is named, and the request does not say whether the choice is left to the builder.", "Do you need a specific platform or tool (for example WordPress, Shopify, a custom build), or can we choose?", 2);
    }
  }

  if (!has("audience") && hasDeliverable) {
    m("audience", "Audience not described", "Nothing says who will use it or what the business does.", "Who is this for, and what does your business do?", 2);
  }

  const designKinds = ["website", "webapp", "ecommerce", "mobile", "app", "design", "logo"];
  if (designKinds.some((k) => kinds.has(k)) && !mentions(/\b(?:figma|mock-?ups?|brand (?:colou?rs?|guidelines)|style guide|colou?r(?:s| palette)?|font|references?|examples? (?:sites?|websites?)|inspiration)\b/i) && !unclearIn("design")) {
    m("design", "No design direction", "No colours, brand assets, mockups or reference sites are given.", "Do you have a logo, brand colours or mockups, or examples of sites you like?", 2);
  } else if (designKinds.some((k) => kinds.has(k)) && unclearIn("design")) {
    // The unclear style word already carries the question; no extra missing item.
  }

  const contentKinds = ["website", "webapp", "ecommerce", "writing", "social", "video"];
  if (contentKinds.some((k) => kinds.has(k)) && !mentions(/\b(?:content|copy|text|images?|photos?|logo|assets?|footage|script)\b[^.;!?\n]{0,50}\b(?:provid\w*|suppl\w*|have|has|ready|send\w*|sent|writ\w*|shar\w*|from you|by you)\b|\b(?:provid\w*|suppl\w*|send|writ\w*|shar\w*)\b[^.;!?\n]{0,40}\b(?:content|copy|text|images?|photos?|assets?)\b/i) && !has("responsibility")) {
    m("content", "Content owner not stated", "Nothing says who writes the text and supplies images, and whether they are ready.", "Who will provide the text, images and logo, and are they ready now?", 2);
  }

  if (!has("revisions") && !mentions(/\brevisions?\b|\brounds? of\b/i) && hasDeliverable) {
    m("revisions", "Revision rounds not stated", "No limit on changes after the first version.", "How many rounds of changes are included before it counts as finished?", 3);
  }

  if (["website", "webapp", "ecommerce", "mobile", "app", "backend"].some((k) => kinds.has(k)) && !mentions(/\b(?:host(?:ing)?|domain|maintenance|maintain|support after|deploy|go live|launch support)\b/i)) {
    m("hosting", "Hosting, domain and upkeep not covered", "Nothing says who hosts it, who owns the domain, or who maintains it after launch.", "Who will handle hosting and the domain, and do you need support after launch?", 3);
  }

  if (hasDeliverable && !mentions(/\b(?:milestone|advance|upfront|deposit|invoice|paid|payment terms|50%|half)\b/i)) {
    m("payment", "Payment terms and approvals not stated", "Nothing says how payment works or who approves each stage.", "How should payment work (advance, milestones), and who signs off on each stage?", 3);
  }

  if (hasDeliverable && ctx.excludedFeatures.length === 0 && !mentions(/\b(?:don't need|do not need|no need for|not included|out of scope|exclud\w+|except for|nothing else)\b/i)) {
    m("scope", "No exclusions stated", "Nothing says what is explicitly not part of the work. Unnamed exclusions are where scope creep starts.", "Is anything explicitly out of scope for this project? Naming it now avoids disputes later.", 3);
  }

  if (mentions(/\b(?:redesign|revamp|rework|improve|upgrade|update|fix|moderni[sz]e|refresh)\b/i) && !mentions(/https?:\/\/|\bwww\.|\b(?:current|existing|old)\s+(?:site|website|app|logo|page)\s+(?:is|at|link)\b/i)) {
    m("content", "Current version not shared", "The request asks to improve something existing but gives no link or access to it.", "Can you share the link or files for the current version, and say what you dislike about it?", 1);
  }

  // Context specific decisions.
  if (kinds.has("ecommerce") && !has("scope") && !ctx.featureKeys.has("payments")) {
    m("payment", "Store setup not described", "An online store needs a product count, a payment method and shipping rules. None are given.", "How many products, which payment methods, and what are the shipping and returns rules?", 1);
  } else if (kinds.has("ecommerce") && !ctx.featureKeys.has("payments")) {
    m("payment", "Payment method not chosen", "An online store was requested without a payment method.", "Which payment methods should customers be able to use?", 2);
  }
  if (kinds.has("logo") && !mentions(/\b(?:svg|png|vector|formats?|pdf|\d+\s+concepts?)\b/i)) {
    m("deliverable", "Logo concepts and file formats not stated", "No number of concepts and no file formats are given.", "How many logo concepts do you want, and which file formats (for example SVG, PNG)?", 2);
  }
  if (kinds.has("social") && !mentions(/\b(?:instagram|facebook|linkedin|twitter|youtube|tiktok|x\b)/i)) {
    m("scope", "Social platforms and volume not stated", "No platforms and no posting volume are given.", "Which platforms, and how many posts per week or month?", 2);
  }
  if (kinds.has("data") && !mentions(/\b(?:data|sources?|csv|excel|sheets?|database|metrics?|kpis?)\b/i)) {
    m("scope", "Data sources and metrics not stated", "A dashboard needs to know where the numbers come from and which ones matter.", "Which data sources feed it, and which metrics must be shown first?", 1);
  }
  if (kinds.has("video") && !mentions(/\b(?:\d+\s*(?:seconds?|secs?|minutes?|mins?)|length|duration)\b/i)) {
    m("scope", "Video length and style not stated", "No length, style or source material is given.", "How long should the video be, what style, and who provides the script and footage?", 2);
  }
  if (kinds.has("writing") && !mentions(/\b(?:words?|tone|length|\d+\s*(?:articles?|posts?))\b/i)) {
    m("scope", "Content length, tone and volume not stated", "No word count, tone or number of pieces is given.", "How many pieces, what length and tone, and in which language?", 2);
  }
}

export function sortItems(items: Item[]): Item[] {
  return [...items].sort((a, b) => a.priority - b.priority);
}
