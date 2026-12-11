"use client";

import { useEffect, useMemo, useState } from "react";
import { decodeAsk, encodeAnswers, type AskPayload } from "@/lib/answers";

/**
 * The page the client opens. The questions travel in the link's fragment, so
 * this page needs no account, no server call and no storage. The client answers
 * in their own words and sends back a short code.
 */
export default function AskPage() {
  const [payload, setPayload] = useState<AskPayload | null>(null);
  const [ready, setReady] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const read = () => {
      const decoded = decodeAsk(window.location.hash.replace(/^#/, ""));
      setPayload(decoded);
      setReady(true);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const filled = useMemo(() => Object.values(answers).filter((a) => a.trim()).length, [answers]);
  const total = payload?.questions.length ?? 0;

  const makeCode = () => {
    if (!payload) return;
    const next = encodeAnswers({
      v: 1,
      title: payload.title,
      answers: payload.questions.map((q) => ({ id: q.id, answer: answers[q.id] ?? "" })),
    });
    setCode(next);
    navigator.clipboard?.writeText(next).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      },
      () => setCopied(false),
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-5 py-10">
      <header className="flex items-center justify-between gap-4">
        <span className="text-sm font-semibold tracking-tight text-[#f4efe8]">BriefReady</span>
        <span className="text-xs text-slate-500">Questions about your project</span>
      </header>

      {!ready && <p className="text-sm text-slate-500">Reading the questions...</p>}

      {ready && !payload && (
        <div className="panel rounded-2xl p-6">
          <h1 className="text-xl font-semibold text-slate-900">This link is incomplete</h1>
          <p className="mt-2 text-sm text-slate-600">
            The questions travel inside the link itself, so a copy that was cut short or forwarded as a screenshot will not open. Ask for the link again and open it
            in one piece.
          </p>
        </div>
      )}

      {payload && (
        <>
          <div className="panel rounded-2xl p-6">
            <h1 className="text-2xl font-semibold leading-tight tracking-[-0.03em] text-slate-900 sm:text-3xl">{payload.title}</h1>
            <p className="mt-2 max-w-xl text-sm text-slate-600">
              A few answers now means the brief matches what you want before any work starts. Write in your own words, in any language. Nothing is sent anywhere
              until you send the code back.
            </p>
            <p className="mt-3 text-xs text-slate-500" aria-live="polite">
              {filled} of {total} answered
            </p>
          </div>

          <ol className="flex flex-col gap-4">
            {payload.questions.map((q, i) => (
              <li key={q.id} className="panel rounded-2xl p-5">
                <label htmlFor={`q-${q.id}`} className="block text-sm font-semibold text-slate-900">
                  <span className="mr-2 font-mono text-xs text-orange-700">{String(i + 1).padStart(2, "0")}</span>
                  {q.text}
                </label>
                {q.about && <p className="mt-1 text-xs italic text-slate-500">You wrote: “{q.about}”</p>}
                <textarea
                  id={`q-${q.id}`}
                  value={answers[q.id] ?? ""}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  rows={2}
                  placeholder="Your answer"
                  className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-[#1f1c1a] px-4 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none focus:ring-4 focus:ring-[#e2733f]/15"
                />
              </li>
            ))}
          </ol>

          <div className="tone-orange rounded-2xl p-5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={makeCode}
                disabled={filled === 0}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#e2733f] px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-[#ee8556] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {code ? "Make the code again" : "Create my answers code"}
              </button>
              <span className="text-xs text-slate-500">Then send the code back the same way this link reached you.</span>
            </div>
            {code && (
              <div className="mt-4">
                <p className="mb-1 text-xs font-medium text-slate-600">{copied ? "Copied to your clipboard." : "Copy this code and send it back:"}</p>
                <textarea
                  readOnly
                  value={code}
                  rows={4}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full resize-none rounded-lg border border-slate-200 bg-[#1f1c1a] px-3 py-2 font-mono text-xs text-slate-700 focus:border-orange-600 focus:outline-none"
                />
                <p className="mt-1 text-xs text-slate-500">Leave answers blank for anything you would rather discuss on a call.</p>
              </div>
            )}
          </div>
        </>
      )}

      <footer className="mt-auto pt-6 text-xs text-slate-500">
        Your answers stay in this browser tab until you copy the code. BriefReady stores nothing on a server.
      </footer>
    </div>
  );
}
