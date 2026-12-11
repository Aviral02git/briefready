"use client";

import type { BriefRecord } from "@/lib/history";
import { Button } from "./ui";

function when(ms: number): string {
  const d = new Date(ms);
  const sameDay = new Date().toDateString() === d.toDateString();
  return sameDay
    ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/**
 * Past reviews kept in this browser. Reopening one is what makes a re-review
 * possible: the next request is compared against the review saved here.
 */
export function HistoryPanel({
  records,
  activeId,
  onOpen,
  onDelete,
  onNew,
}: {
  records: BriefRecord[];
  activeId: string | null;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
}) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="text-sm text-slate-600">
          {records.length ? `${records.length} saved in this browser. Reopen one to compare an updated request against it.` : "Every review is saved in this browser, so you can reopen it later."}
        </p>
        <span className="ml-auto">
          <Button onClick={onNew}>New request</Button>
        </span>
      </div>
      {records.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
          Nothing saved yet. Review a request and it appears here, with its readiness score.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {records.map((r) => (
            <li
              key={r.id}
              className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 text-sm ${
                r.id === activeId ? "border-orange-600/50 bg-orange-600/[0.07]" : "border-slate-200 bg-[#25221f]"
              }`}
            >
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => onOpen(r.id)}
                  className="block max-w-full truncate text-left font-medium text-slate-900 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                >
                  {r.title}
                </button>
                <p className="mt-0.5 text-xs text-slate-500">
                  {when(r.updatedAt)} · {r.mode === "thread" ? `thread of ${r.thread?.messages.length ?? 0}` : "single request"} · {r.readiness}% ready ·{" "}
                  {r.items.filter((i) => i.label !== "confirmed").length} open
                </p>
              </div>
              {r.id === activeId && <span className="rounded-full bg-orange-600/15 px-2 py-0.5 text-[11px] font-medium text-orange-700">Open</span>}
              <Button onClick={() => onOpen(r.id)}>Reopen</Button>
              <Button variant="quiet" onClick={() => onDelete(r.id)} aria-label={`Delete ${r.title}`}>
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
