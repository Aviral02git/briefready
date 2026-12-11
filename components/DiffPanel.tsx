"use client";

import { useState } from "react";
import type { ReviewDiff } from "@/lib/diff";
import { Button, copyText } from "./ui";

function Side({ label, text, tone }: { label: string; text?: string; tone: "before" | "after" }) {
  if (!text) return null;
  return (
    <div className={`rounded-md border-l-2 p-2 text-xs ${tone === "before" ? "border-slate-300 bg-[#25221f]" : "border-orange-600/60 bg-orange-600/[0.07]"}`}>
      <span className="mb-1 block font-semibold text-slate-800">{label}</span>
      <span className="italic text-slate-700">“{text}”</span>
    </div>
  );
}

/** What moved between the earlier review and this one. */
export function DiffPanel({ diff, earlierTitle }: { diff: ReviewDiff; earlierTitle: string }) {
  const [open, setOpen] = useState(true);
  const total = diff.kept.length + diff.changed.length + diff.added.length + diff.resolved.length + diff.dropped.length;
  return (
    <div className="mb-6 rounded-xl border border-slate-200 bg-[#25221f] p-4">
      <div className="flex flex-wrap items-baseline gap-2">
        <h3 className="text-base font-semibold text-slate-900">Re-review: what changed</h3>
        <p className="text-xs text-slate-500">
          Compared with “{earlierTitle}” · {diff.summary}
        </p>
        <span className="ml-auto">
          <Button variant="quiet" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? "Hide details" : "Show details"}
          </Button>
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {[
          ["Unchanged", diff.kept.length, "text-slate-700 ring-slate-200"],
          ["Reopened", diff.changed.length, "text-orange-700 ring-orange-600/40"],
          ["New", diff.added.length, "text-slate-700 ring-slate-200"],
          ["Closed", diff.resolved.length + diff.dropped.length, "text-slate-700 ring-slate-200"],
        ].map(([label, count, cls]) => (
          <span key={String(label)} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${cls}`}>
            {label}: {count}
          </span>
        ))}
      </div>
      {open && total > 0 && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {diff.changed.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-orange-700">Reopened because it changed</h4>
              <ul className="flex flex-col gap-2">
                {diff.changed.map((c, k) => (
                  <li key={`c${k}`}>
                    <p className="text-sm font-medium text-slate-900">{c.title}</p>
                    <div className="mt-1 grid gap-1.5">
                      <Side label="Earlier review" text={c.before} tone="before" />
                      <Side label="This request" text={c.after} tone="after" />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {diff.added.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">New in this request</h4>
              <ul className="flex flex-col gap-1.5">
                {diff.added.map((c, k) => (
                  <li key={`a${k}`} className="text-sm text-slate-700">
                    {c.title}
                    {c.after && <span className="text-xs italic text-slate-500"> · “{c.after}”</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {diff.kept.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Unchanged since the earlier review</h4>
              <ul className="flex flex-col gap-1.5">
                {diff.kept.map((c, k) => (
                  <li key={`k${k}`} className="text-sm text-slate-700">
                    {c.title}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {diff.resolved.length + diff.dropped.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Closed since the earlier review</h4>
              <ul className="flex flex-col gap-1.5">
                {[...diff.resolved, ...diff.dropped].map((c, k) => (
                  <li key={`r${k}`} className="text-sm text-slate-700">
                    {c.title}
                    {c.after && <span className="text-xs italic text-slate-500"> · “{c.after}”</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        Settled points are kept only when the client’s words still appear in the updated request. A changed decision is reopened with both versions quoted.
        <Button
          variant="quiet"
          onClick={async () => {
            const text = [
              `Re-review against "${earlierTitle}": ${diff.summary}`,
              ...diff.changed.map((c) => `Changed: ${c.title} (was "${c.before}", now "${c.after}")`),
              ...diff.added.map((c) => `New: ${c.title}`),
              ...diff.kept.map((c) => `Kept: ${c.title}`),
            ].join("\n");
            await copyText(text);
          }}
        >
          Copy summary
        </Button>
      </p>
    </div>
  );
}
