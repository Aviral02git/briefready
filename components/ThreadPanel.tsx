"use client";

import type { Conflict } from "@/lib/conflicts";
import type { ThreadMessage } from "@/lib/thread";
import type { Item } from "@/lib/types";

function snippet(text: string, max = 90): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > 40 ? cut.slice(0, space) : cut).trimEnd()}...`;
}

/**
 * The thread as it arrived: every message with its speaker, and every point the
 * client stated twice or reversed, quoted side by side.
 */
export function ThreadPanel({
  messages,
  speakers,
  note,
  conflicts,
  items,
  onPick,
}: {
  messages: ThreadMessage[];
  speakers: string[];
  note?: string;
  conflicts: Conflict[];
  items: Item[];
  onPick: (id: string) => void;
}) {
  return (
    <div className="mb-6 grid gap-4">
      <div className="rounded-xl border border-slate-200 bg-[#25221f] p-4">
        <div className="flex flex-wrap items-baseline gap-2">
          <h3 className="text-base font-semibold text-slate-900">
            Thread: {messages.length} messages
            {speakers.length ? `, ${speakers.length} ${speakers.length === 1 ? "speaker" : "speakers"}` : ""}
          </h3>
          <p className="text-xs text-slate-500">Every point below is attributed to the message that stated it.</p>
        </div>
        {note && <p className="mt-1 text-xs text-amber-300">{note}</p>}
        <ol className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {messages.map((m) => {
            const mine = items.filter((i) => i.message === m.index);
            const first = mine[0];
            return (
              <li key={m.index} className="min-w-52 max-w-64 shrink-0">
                <button
                  type="button"
                  onClick={() => first && onPick(first.id)}
                  className="h-full w-full rounded-lg border border-slate-200 bg-[#1f1c1a] p-2.5 text-left transition hover:border-orange-600/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-slate-900">{m.label}</span>
                    <span className="shrink-0 rounded-full bg-[#25221f] px-1.5 py-0.5 font-mono text-[10px] text-slate-500 ring-1 ring-slate-200">#{m.index}</span>
                  </span>
                  <span className="mt-1 line-clamp-3 block text-xs leading-relaxed text-slate-600">{snippet(m.text)}</span>
                  <span className="mt-1 block text-[11px] text-slate-500">{mine.length} point{mine.length === 1 ? "" : "s"}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="rounded-xl border border-amber-400/30 bg-amber-400/[0.06] p-4">
        <h3 className="text-base font-semibold text-slate-900">
          Changes of mind {conflicts.length ? <span className="ml-1 rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-medium text-amber-300">{conflicts.length}</span> : null}
        </h3>
        {conflicts.length === 0 ? (
          <p className="mt-1 text-sm text-slate-600">Nothing in this thread contradicts itself. Each decision is stated once.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {conflicts.map((c) => (
              <li key={c.id} className="rounded-lg border border-slate-200 bg-[#1f1c1a] p-3">
                <p className="text-sm font-semibold text-slate-900">
                  {c.topic}
                  <span className="ml-2 rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                    {c.kind === "changed" ? "restated" : "ruled out"}
                  </span>
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {[c.a, c.b].map((side, k) => (
                    <blockquote key={k} className={`rounded-md border-l-2 p-2 text-xs ${k === 0 ? "border-slate-300 bg-[#25221f]" : "border-orange-600/60 bg-orange-600/[0.07]"}`}>
                      <span className="mb-1 block font-semibold text-slate-800">
                        {side.speaker}, message {side.message}
                        {k === 1 && <span className="ml-1 font-normal text-orange-700">later</span>}
                      </span>
                      <span className="italic text-slate-700">“{side.quote}”</span>
                    </blockquote>
                  ))}
                </div>
                <p className="mt-2 text-xs text-slate-500">{c.note}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
