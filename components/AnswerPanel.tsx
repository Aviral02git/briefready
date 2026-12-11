"use client";

import { useState } from "react";
import type { AskPayload } from "@/lib/answers";
import { AutoTextarea, Button, copyText } from "./ui";

/**
 * The round trip: the open questions go out as a link, the client answers on
 * that page, and the reply code pasted here marks each point Confirmed with the
 * client's own words.
 */
export function AnswerPanel({
  payload,
  link,
  note,
  error,
  onBuild,
  onApply,
}: {
  payload: AskPayload | null;
  link: string;
  note: string;
  error: string;
  onBuild: () => void;
  onApply: (code: string) => void;
}) {
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const count = payload?.questions.length ?? 0;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-200 bg-[#1f1c1a] p-4">
        <h3 className="text-base font-semibold text-slate-900">1. Send the questions</h3>
        <p className="mt-1 text-sm text-slate-600">
          The link carries your {count || "open"} question{count === 1 ? "" : "s"} in the address itself. Nothing is stored on a server, and the client needs no account.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={onBuild} disabled={!payload || count === 0}>
            {link ? "Rebuild the link" : "Create answer link"}
          </Button>
          {link && (
            <>
              <Button
                onClick={async () => {
                  setCopied(await copyText(link));
                  window.setTimeout(() => setCopied(false), 1800);
                }}
              >
                {copied ? "Copied" : "Copy link"}
              </Button>
              <a href={link} target="_blank" rel="noreferrer" className="text-sm font-medium text-orange-700 underline-offset-2 hover:underline">
                Preview it
              </a>
            </>
          )}
        </div>
        {link && (
          <>
            <label htmlFor="answer-link" className="mt-3 block text-xs font-medium text-slate-500">
              Answer link
            </label>
            <input
              id="answer-link"
              readOnly
              value={link}
              onFocus={(e) => e.currentTarget.select()}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-[#25221f] px-3 py-2 font-mono text-xs text-slate-700 focus:border-orange-600 focus:outline-none focus:ring-4 focus:ring-[#e2733f]/15"
            />
            <p className="mt-1 text-xs text-slate-500">
              {link.length.toLocaleString()} characters. If it is too long for one message, send it as a file or use the copied summary instead.
            </p>
          </>
        )}
        {payload && count > 0 && (
          <ol className="mt-3 flex flex-col gap-1 text-xs text-slate-600">
            {payload.questions.map((q, i) => (
              <li key={q.id}>
                <span className="font-mono text-slate-500">{i + 1}.</span> {q.text}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-[#1f1c1a] p-4">
        <h3 className="text-base font-semibold text-slate-900">2. Paste the client’s reply</h3>
        <p className="mt-1 text-sm text-slate-600">
          The client sends back a short code from the answer page. Paste it here and each answer becomes a Confirmed point, quoted in the client’s words.
        </p>
        <div className="mt-3">
          <label htmlFor="answer-code" className="sr-only">
            Client reply code
          </label>
          <AutoTextarea
            id="answer-code"
            value={code}
            onChange={setCode}
            minRows={4}
            placeholder="Paste the code from the answer page"
            className="font-mono text-xs"
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={() => onApply(code)} disabled={!code.trim()}>
            Apply answers
          </Button>
          <Button variant="quiet" onClick={() => setCode("")} disabled={!code}>
            Clear
          </Button>
        </div>
        {note && <p className="mt-3 rounded-lg bg-orange-600/10 p-2 text-sm text-orange-700 ring-1 ring-orange-600/30">{note}</p>}
        {error && <p className="mt-3 text-sm font-semibold text-red-300">{error}</p>}
      </div>
    </div>
  );
}
