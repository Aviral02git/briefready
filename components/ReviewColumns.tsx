"use client";

import type { Item, Label } from "@/lib/types";

const META: Record<Label, { title: string; blurb: string; ring: string; badge: string; dot: string }> = {
  confirmed: {
    title: "Confirmed",
    blurb: "The request says it clearly.",
    ring: "border-[#f3e6d6]/25",
    badge: "bg-[#f3e6d6]/10 text-[#f3e6d6]",
    dot: "bg-[#f3e6d6]",
  },
  unclear: {
    title: "Unclear",
    blurb: "The wording can be read more than one way.",
    ring: "border-amber-400/30",
    badge: "bg-amber-400/10 text-amber-300",
    dot: "bg-amber-400/100",
  },
  missing: {
    title: "Missing",
    blurb: "An important decision the request never settles.",
    ring: "border-orange-600/40 border-dashed",
    badge: "bg-orange-600/10 text-orange-700",
    dot: "bg-orange-600",
  },
};

const PRIORITY = ["", "High", "Medium", "Low"];

export function ReviewColumns({
  items,
  activeId,
  onPick,
  onRemove,
}: {
  items: Item[];
  activeId: string | null;
  onPick: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-3 md:items-stretch">
      {(["confirmed", "unclear", "missing"] as Label[]).map((label) => {
        const list = items.filter((i) => i.label === label).sort((a, b) => a.priority - b.priority);
        const m = META[label];
        return (
          <div key={label} className="flex min-h-0 flex-col rounded-xl bg-[#1f1c1a] p-3 ring-1 ring-slate-200 md:h-[34rem]">
            <div className="mb-2 shrink-0 px-1">
              <h3 className="flex items-center gap-2 text-base font-semibold tracking-[-0.02em] text-slate-900">
                <span className={`h-2.5 w-2.5 rounded-full ${m.dot}`} aria-hidden />
                {m.title}
                <span className="rounded-full bg-[#25221f] px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200">{list.length}</span>
              </h3>
              <p className="text-xs text-slate-500">{m.blurb}</p>
            </div>
            <ul className="flex max-h-[26rem] flex-col gap-2 overflow-y-auto overscroll-contain pr-1 [scrollbar-color:#4a3424_transparent] [scrollbar-width:thin] md:max-h-none md:min-h-0 md:flex-1">
              {list.length === 0 && <li className="rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-500">Nothing here.</li>}
              {list.map((i) => (
                <li
                  key={i.id}
                  className={`group shrink-0 rounded-xl border bg-[#25221f] ${label === "confirmed" ? "p-3" : "p-3.5"} text-sm ${m.ring} ${activeId === i.id ? "ring-2 ring-orange-500" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onPick(i.id)}
                      className="text-left font-medium text-slate-900 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                    >
                      {i.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(i.id)}
                      aria-label={`Remove: ${i.title}`}
                      className="rounded px-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                    >
                      ×
                    </button>
                  </div>
                  {i.quote && (
                    <blockquote className="mt-1.5 border-l-2 border-slate-300 pl-2 text-xs italic text-slate-600">
                      “{i.quote}”
                    </blockquote>
                  )}
                  {i.previous && (
                    <p className="mt-1.5 rounded border-l-2 border-amber-400/60 pl-2 text-xs text-amber-300">
                      Earlier review settled it as “{i.previous}”
                    </p>
                  )}
                  {(label !== "confirmed" || !i.quote) && <p className="mt-1.5 text-xs text-slate-600">{i.note}</p>}
                  {i.question && (
                    <p className="mt-1.5 text-xs text-slate-800">
                      <span className="font-semibold">Ask: </span>
                      {i.question}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {i.speaker && i.message !== undefined && (
                      <span className="rounded-full bg-[#25221f] px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200" title={`Message ${i.message} of the pasted thread`}>
                        {i.speaker}, msg {i.message}
                      </span>
                    )}
                    {label !== "confirmed" && (
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${m.badge}`}>{PRIORITY[i.priority]} priority</span>
                    )}
                    {i.source === "client" && (
                      <span className="rounded-full bg-orange-600/15 px-2 py-0.5 text-[11px] font-medium text-orange-700" title="Confirmed by the client through the answer link">
                        Client answered
                      </span>
                    )}
                    {i.source === "carried" && (
                      <span className="rounded-full bg-[#25221f] px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200" title="Settled in the earlier review and still stated in this request">
                        From earlier review
                      </span>
                    )}
                    {i.source === "ai" && (
                      <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-medium text-orange-800" title={i.quote ? "Found by the language model. Its quote was checked against your text." : "Suggested by the language model. It describes something absent, so there is no quote."}>
                        {i.quote ? "AI pass, quote verified" : "AI pass"}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
