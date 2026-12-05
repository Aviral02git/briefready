import type { BriefSection, ChecklistEntry, Item, Outputs, Priority, QuestionEntry } from "./types";

const TBC = "To be confirmed";

const byPriority = (a: Item, b: Item) => a.priority - b.priority;
const q = (s?: string) => (s ? ` (client wrote: "${s}")` : "");

function lines(items: Item[], fmt: (i: Item) => string): string {
  return items.length ? items.map((i) => `- ${fmt(i)}`).join("\n") : "";
}

export function deriveOutputs(text: string, items: Item[]): Outputs {
  const confirmed = (cat: string) => items.filter((i) => i.label === "confirmed" && i.category === cat);
  const open = items.filter((i) => i.label !== "confirmed").sort(byPriority);
  const section = (key: string, title: string, body: string, fallback: string): BriefSection => ({
    key,
    title,
    body: body || fallback,
  });

  const timing = confirmed("timeline");
  const budget = confirmed("budget");
  const brief: BriefSection[] = [
    section(
      "request",
      "Original request",
      text
        .trim()
        .split("\n")
        .map((l) => `> ${l}`)
        .join("\n"),
      TBC,
    ),
    section("deliverables", "Deliverables", lines(confirmed("deliverable"), (i) => `${i.title}${q(i.quote)}`), `${TBC}: what exactly is delivered`),
    section(
      "scope",
      "Features and scope",
      lines([...confirmed("feature"), ...confirmed("scope")], (i) => `${i.title}${q(i.quote)}`),
      `${TBC}: pages, screens and features`,
    ),
    section(
      "constraints",
      "Constraints and technology",
      lines([...confirmed("constraint"), ...confirmed("technology")], (i) => `${i.title.replace(/^Requirement: /, "")}${q(i.quote)}`),
      `${TBC}: platform, tools and rules`,
    ),
    section("timeline", "Timeline", lines(timing, (i) => `${i.title.replace(/^Timing: /, "")}${q(i.quote)}`), `${TBC}: deadline`),
    section("budget", "Budget", lines(budget, (i) => `${i.title.replace(/^Budget: /, "")}${q(i.quote)}`), `${TBC}: budget`),
    section(
      "responsibilities",
      "Responsibilities",
      lines(confirmed("responsibility"), (i) => `${i.title}${q(i.quote)}`),
      `${TBC}: who provides content and assets, who approves`,
    ),
    section("audience", "Audience and context", lines(confirmed("audience"), (i) => i.title.replace(/^Context: /, "") + q(i.quote)), `${TBC}: who it is for`),
    section(
      "open",
      "Open items",
      lines(open, (i) => `${i.title} (${i.label === "unclear" ? "unclear wording" : "not mentioned"}): ${TBC}`),
      "None",
    ),
  ];

  const checklist: ChecklistEntry[] = [];
  let n = 0;
  const push = (text: string, status: "confirmed" | "tbc") => checklist.push({ id: `c${++n}`, text, status, done: false });
  const prefix: Record<string, string> = {
    deliverable: "Deliver",
    feature: "Include",
    scope: "Scope",
    technology: "Use",
    constraint: "Follow",
    timeline: "Deadline",
    budget: "Budget",
    responsibility: "Responsibility",
    revisions: "Revisions",
    audience: "Audience",
  };
  for (const cat of ["deliverable", "feature", "scope", "technology", "constraint", "timeline", "budget", "responsibility", "revisions", "audience"]) {
    for (const i of confirmed(cat)) {
      const t = i.title.replace(/^(?:Requirement|Timing|Budget|Technology|Platform|Context): /, "");
      push(`${prefix[cat]}: ${t}`, "confirmed");
    }
  }
  for (const i of open) push(`${TBC}: ${i.title.replace(/^"([^"]+)" is vague$/, "meaning of \"$1\"")}`, "tbc");

  return { brief, checklist, questions: deriveQuestions(items) };
}

export function deriveQuestions(items: Item[]): QuestionEntry[] {
  const withQ = items.filter((i) => i.label !== "confirmed" && i.question).sort(byPriority);
  // A missing item whose topic already has an unclear item with a question is covered by that question.
  const unclearCats = new Set(items.filter((i) => i.label === "unclear" && i.question).map((i) => i.category));
  const picked = withQ.filter((i) => !(i.label === "missing" && unclearCats.has(i.category)));
  const seen = new Set<string>();
  const unique = picked.filter((i) => {
    const k = i.question!.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const out: QuestionEntry[] = [];
  const main = unique.filter((i) => i.priority <= 2).slice(0, 8);
  const rest = [...unique.filter((i) => i.priority <= 2).slice(8), ...unique.filter((i) => i.priority === 3)];
  main.forEach((i, idx) => out.push({ id: `q${idx + 1}`, priority: i.priority as Priority, text: i.question!, about: i.quote }));
  if (rest.length) {
    out.push({
      id: `q${out.length + 1}`,
      priority: 3,
      text: `A few smaller points: ${rest.map((i) => i.question!.replace(/\?$/, "")).join("; ")}?`,
    });
  }
  return out;
}

export function questionsMessage(qs: QuestionEntry[]): string {
  if (!qs.length) return "";
  const head = "Thanks for the details. Before I start, I need a few answers so we both expect the same result:";
  return `${head}\n\n${qs.map((x, i) => `${i + 1}. ${x.text}`).join("\n")}\n\nOnce I have these I can send a firm brief.`;
}

export function briefMarkdown(brief: BriefSection[]): string {
  return `# Project brief (draft)\n\n${brief.map((s) => `## ${s.title}\n${s.body}`).join("\n\n")}\n`;
}

export function checklistText(list: ChecklistEntry[]): string {
  return list.map((c) => `[${c.done ? "x" : " "}] ${c.text}`).join("\n");
}

export function fullMarkdown(o: Outputs): string {
  return `${briefMarkdown(o.brief)}\n## Deliverables checklist\n${checklistText(o.checklist)}\n\n## Questions for the client\n${o.questions.map((x, i) => `${i + 1}. [${["", "High", "Medium", "Low"][x.priority]}] ${x.text}`).join("\n")}\n`;
}
