"use client";

import type { Item } from "@/lib/types";

interface Seg {
  text: string;
  ids: string[];
  label: "confirmed" | "unclear" | null;
}

export function buildSegments(text: string, items: Item[]): Seg[] {
  const spans = items.filter((i) => i.label !== "missing" && i.start !== undefined && i.end !== undefined);
  const cuts = new Set<number>([0, text.length]);
  spans.forEach((s) => {
    cuts.add(s.start!);
    cuts.add(s.end!);
  });
  const pts = [...cuts].sort((a, b) => a - b);
  const segs: Seg[] = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k];
    const b = pts[k + 1];
    if (a === b) continue;
    const cover = spans.filter((s) => s.start! <= a && s.end! >= b);
    const label = cover.some((s) => s.label === "unclear") ? "unclear" : cover.length ? "confirmed" : null;
    segs.push({ text: text.slice(a, b), ids: cover.map((s) => s.id), label });
  }
  return segs;
}

export function Highlighted({
  text,
  items,
  activeId,
  onPick,
}: {
  text: string;
  items: Item[];
  activeId: string | null;
  onPick: (id: string) => void;
}) {
  const segs = buildSegments(text, items);
  return (
    <div className="max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-[#0e0a07] p-5 text-[16px] leading-8 text-slate-800 ring-1 ring-slate-200" aria-label="Original request with highlights">
      {segs.map((s, i) =>
        s.label ? (
          <mark
            key={i}
            id={`seg-${s.ids[0]}`}
            onClick={() => onPick(s.ids[s.ids.length - 1])}
            className={`hl cursor-pointer ${s.label === "unclear" ? "hl-unclear" : "hl-confirmed"} ${activeId && s.ids.includes(activeId) ? "hl-active" : ""}`}
          >
            {s.text}
          </mark>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </div>
  );
}
