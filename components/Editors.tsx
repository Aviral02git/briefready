"use client";

import { AutoTextarea, Button } from "./ui";
import type { BriefSection, ChecklistEntry, Priority, QuestionEntry } from "@/lib/types";

export function BriefEditor({ sections, onChange }: { sections: BriefSection[]; onChange: (s: BriefSection[]) => void }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {sections.map((s, idx) => {
        const tbc = /To be confirmed/.test(s.body);
        return (
          <div key={s.key} className={s.key === "request" || s.key === "open" ? "md:col-span-2" : ""}>
            <label htmlFor={`brief-${s.key}`} className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-800">
              {s.title}
              {tbc && s.key !== "request" && s.key !== "open" && (
                <span className="rounded-full bg-orange-600/10 px-2 py-0.5 text-[11px] font-medium text-orange-700">has To be confirmed</span>
              )}
            </label>
            <AutoTextarea
              id={`brief-${s.key}`}
              value={s.body}
              onChange={(v) => onChange(sections.map((x, i) => (i === idx ? { ...x, body: v } : x)))}
            />
          </div>
        );
      })}
    </div>
  );
}

export function ChecklistEditor({ list, onChange }: { list: ChecklistEntry[]; onChange: (l: ChecklistEntry[]) => void }) {
  const set = (id: string, patch: Partial<ChecklistEntry>) => onChange(list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const done = list.filter((c) => c.done).length;
  return (
    <div>
      <p className="mb-2 text-xs text-slate-500" aria-live="polite">
        {done} of {list.length} ticked
      </p>
      <ul className="flex flex-col gap-2">
        {list.map((c) => (
          <li key={c.id} className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={c.done}
              onChange={(e) => set(c.id, { done: e.target.checked })}
              aria-label={`Done: ${c.text}`}
              className="mt-2.5 h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
            />
            <AutoTextarea
              value={c.text}
              onChange={(v) => set(c.id, { text: v })}
              minRows={1}
              aria-label="Checklist item"
              className={c.done ? "text-slate-400 line-through" : ""}
            />
            <span
              className={`mt-2 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                c.status === "confirmed" ? "bg-[#f3e6d6]/10 text-[#f3e6d6]" : "bg-orange-600/10 text-orange-700"
              }`}
            >
              {c.status === "confirmed" ? "Confirmed" : "To be confirmed"}
            </span>
            <button
              type="button"
              aria-label={`Delete: ${c.text}`}
              onClick={() => onChange(list.filter((x) => x.id !== c.id))}
              className="mt-1.5 rounded px-1.5 text-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <Button
        className="mt-3"
        onClick={() => onChange([...list, { id: `c${Date.now()}`, text: "To be confirmed: ", status: "tbc", done: false }])}
      >
        + Add item
      </Button>
    </div>
  );
}

const LABEL: Record<Priority, string> = { 1: "High", 2: "Medium", 3: "Low" };

export function QuestionEditor({ list, onChange }: { list: QuestionEntry[]; onChange: (l: QuestionEntry[]) => void }) {
  const set = (id: string, patch: Partial<QuestionEntry>) => onChange(list.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  return (
    <div>
      <ol className="flex flex-col gap-3">
        {list.map((q, idx) => (
          <li key={q.id} className="flex items-start gap-2">
            <span className="mt-2 w-5 shrink-0 text-right text-sm font-semibold text-slate-500">{idx + 1}.</span>
            <div className="flex-1">
              <AutoTextarea value={q.text} onChange={(v) => set(q.id, { text: v })} aria-label={`Question ${idx + 1}`} />
              {q.about && <p className="mt-1 text-xs text-slate-500">About the client wording: “{q.about}”</p>}
            </div>
            <select
              value={q.priority}
              onChange={(e) => set(q.id, { priority: Number(e.target.value) as Priority })}
              aria-label={`Priority of question ${idx + 1}`}
              className="mt-1.5 rounded-lg border border-slate-300 bg-[#17110b] px-2 py-1.5 text-xs text-slate-700 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
            >
              {([1, 2, 3] as Priority[]).map((p) => (
                <option key={p} value={p}>
                  {LABEL[p]}
                </option>
              ))}
            </select>
            <div className="mt-1 flex flex-col">
              <button
                type="button"
                aria-label={`Move question ${idx + 1} up`}
                disabled={idx === 0}
                onClick={() => {
                  const l = [...list];
                  [l[idx - 1], l[idx]] = [l[idx], l[idx - 1]];
                  onChange(l);
                }}
                className="rounded px-1.5 text-xs text-slate-500 hover:bg-slate-100 disabled:opacity-30"
              >
                ▲
              </button>
              <button
                type="button"
                aria-label={`Move question ${idx + 1} down`}
                disabled={idx === list.length - 1}
                onClick={() => {
                  const l = [...list];
                  [l[idx + 1], l[idx]] = [l[idx], l[idx + 1]];
                  onChange(l);
                }}
                className="rounded px-1.5 text-xs text-slate-500 hover:bg-slate-100 disabled:opacity-30"
              >
                ▼
              </button>
            </div>
            <button
              type="button"
              aria-label={`Delete question ${idx + 1}`}
              onClick={() => onChange(list.filter((x) => x.id !== q.id))}
              className="mt-1.5 rounded px-1.5 text-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              ×
            </button>
          </li>
        ))}
      </ol>
      <Button className="mt-3" onClick={() => onChange([...list, { id: `q${Date.now()}`, priority: 2, text: "" }])}>
        + Add question
      </Button>
    </div>
  );
}
