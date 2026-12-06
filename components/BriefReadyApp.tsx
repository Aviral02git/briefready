"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { analyze } from "@/lib/analyze";
import { MAX_INPUT_CHARS, extractFile } from "@/lib/extract";
import { mergeAiItems } from "@/lib/merge";
import { briefMarkdown, checklistText, deriveOutputs, fullMarkdown, questionsMessage } from "@/lib/derive";
import { coverage, readiness } from "@/lib/score";
import { EXAMPLES } from "@/lib/examples";
import type { Item, Outputs } from "@/lib/types";
import { BriefEditor, ChecklistEditor, QuestionEditor } from "./Editors";
import { Highlighted } from "./Highlighted";
import { Logo } from "./Logo";
import { ReviewColumns } from "./ReviewColumns";
import { AutoTextarea, Button, Section, copyText, download } from "./ui";

const KEY = "briefready:v1";

type AiState = "idle" | "running" | "done" | "off" | "failed";

interface Saved {
  text: string;
  analyzed: string;
  items: Item[];
  outputs: Outputs | null;
  dirty: boolean;
  useAi: boolean;
}

export default function BriefReadyApp() {
  const [text, setText] = useState("");
  const [analyzed, setAnalyzed] = useState("");
  const [items, setItemsState] = useState<Item[]>([]);
  const itemsRef = useRef<Item[]>([]);
  const setItems = (next: Item[] | ((cur: Item[]) => Item[])) => {
    setItemsState((cur) => {
      const v = typeof next === "function" ? next(cur) : next;
      itemsRef.current = v;
      return v;
    });
  };
  const [outputs, setOutputs] = useState<Outputs | null>(null);
  const [dirty, setDirty] = useState(false);
  const [stale, setStale] = useState(false);
  const [useAi, setUseAi] = useState(true);
  const [ai, setAi] = useState<AiState>("idle");
  const [aiNote, setAiNote] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [loaded, setLoaded] = useState(false);
  const runId = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [fileNote, setFileNote] = useState("");
  const [fileError, setFileError] = useState("");

  // Restore the last session from this browser only.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw) as Saved;
        // One-time restore from localStorage after mount (SSR-safe), so setState in an effect is intended.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setText(s.text ?? "");
        setAnalyzed(s.analyzed ?? "");
        setItems(s.items ?? []);
        setOutputs(s.outputs ?? null);
        setDirty(!!s.dirty);
        setUseAi(s.useAi ?? true);
      }
    } catch {
      /* ignore a corrupt save */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      const s: Saved = { text, analyzed, items, outputs, dirty, useAi };
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* storage full or blocked */
    }
  }, [loaded, text, analyzed, items, outputs, dirty, useAi]);

  const say = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((t) => (t === m ? "" : t)), 2200);
  }, []);

  const rebuild = useCallback((req: string, list: Item[]) => {
    setOutputs(deriveOutputs(req, list));
    setDirty(false);
    setStale(false);
  }, []);

  const run = useCallback(
    async (input: string) => {
      const req = input.trim();
      if (!req) return;
      const id = ++runId.current;
      const base = analyze(req);
      setAnalyzed(req);
      setItems(base);
      rebuild(req, base);
      setActive(null);
      setAiNote("");
      requestAnimationFrame(() => document.getElementById("review")?.scrollIntoView({ behavior: "smooth", block: "start" }));
      if (!useAi) {
        setAi("off");
        return;
      }
      setAi("running");
      try {
        const ctrl = new AbortController();
        const t = window.setTimeout(() => ctrl.abort(), 15000);
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: req }),
          signal: ctrl.signal,
        });
        window.clearTimeout(t);
        const data = await res.json();
        if (id !== runId.current) return;
        if (!res.ok || !data.ai) {
          setAi("failed");
          setAiNote(
            data.reason === "no-key"
              ? "AI pass is not configured on this server. The rule-based review above is complete."
              : "AI pass was unavailable, so this review uses the built-in rules only.",
          );
          return;
        }
        const extra: Item[] = data.items ?? [];
        setAi("done");
        if (extra.length === 0) {
          setAiNote(data.dropped ? `AI pass found nothing new it could back with a quote (${data.dropped} unverified suggestion(s) dropped).` : "AI pass found nothing to add.");
          return;
        }
        // Merge into the CURRENT items so edits or deletions made while the AI call was in flight are kept.
        const merged = mergeAiItems(itemsRef.current, extra.map((e, k) => ({ ...e, id: `a${k + 1}` })));
        setItems(merged);
        setAiNote(`AI pass added ${extra.length} point(s). Each one with a quote was checked against your text${data.dropped ? `; ${data.dropped} unverifiable suggestion(s) were dropped` : ""}.`);
        // Rebuild outputs unless the user has already started editing them.
        setDirty((d) => {
          if (d) setStale(true);
          else setOutputs(deriveOutputs(req, merged));
          return d;
        });
      } catch {
        if (id !== runId.current) return;
        setAi("failed");
        setAiNote("AI pass timed out, so this review uses the built-in rules only.");
      }
    },
    [rebuild, useAi],
  );

  const remove = (id: string) => {
    const next = items.filter((i) => i.id !== id);
    setItems(next);
    if (dirty) setStale(true);
    else setOutputs(deriveOutputs(analyzed, next));
  };

  const pick = (id: string) => {
    setActive(id);
    document.getElementById(`seg-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const edit = (patch: Partial<Outputs>) => {
    setOutputs((o) => (o ? { ...o, ...patch } : o));
    setDirty(true);
  };

  const attach = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFileError("");
    setFileNote("");
    const header = `${text ? "\n\n" : ""}--- Attached: ${file.name} ---\n`;
    const room = MAX_INPUT_CHARS - text.length - header.length;
    if (room <= 0) {
      setFileError(`The request is already at the ${MAX_INPUT_CHARS.toLocaleString()} character limit.`);
      return;
    }
    setReading(true);
    try {
      const r = await extractFile(file.name, new Uint8Array(await file.arrayBuffer()), room);
      setText((t) => `${t}${header}${r.text}`);
      const notes: string[] = [];
      if (r.pageCapped && r.totalPages) notes.push(`This PDF has ${r.totalPages} pages; only the first 30 were read. Paste anything important from the rest.`);
      if (r.truncated) notes.push("Only the first part of this file fit. Trim it or paste the key parts.");
      if (notes.length) setFileNote(notes.join(" "));
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "Could not read that file.");
    } finally {
      setReading(false);
    }
  };

  const counts = {
    confirmed: items.filter((i) => i.label === "confirmed").length,
    unclear: items.filter((i) => i.label === "unclear").length,
    missing: items.filter((i) => i.label === "missing").length,
  };
  const score = readiness(items);
  const areas = coverage(items);

  const doCopy = async (label: string, value: string) => say((await copyText(value)) ? `${label} copied` : "Copy failed. Select the text and copy it manually.");

  const reset = () => {
    runId.current++;
    setText("");
    setAnalyzed("");
    setItems([]);
    setOutputs(null);
    setDirty(false);
    setStale(false);
    setAi("idle");
    setAiNote("");
    setFileNote("");
    setFileError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const hasResult = outputs !== null && analyzed !== "";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-[#1b1917]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <a href="#top" className="flex items-center gap-2 text-slate-900">
            <Logo />
          </a>
          {hasResult && (
            <nav aria-label="Sections" className="hidden gap-1 text-sm sm:flex">
              {[
                ["review", "Review"],
                ["brief", "Brief"],
                ["checklist", "Checklist"],
                ["questions", "Questions"],
              ].map(([id, label]) => (
                <a key={id} href={`#${id}`} className="rounded-full px-3.5 py-1.5 text-slate-600 transition hover:bg-orange-600/10 hover:text-slate-900">
                  {label}
                </a>
              ))}
            </nav>
          )}
        </div>
      </header>

      <div id="top" className="bg-[#1b1917]">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-5 pb-10 pt-4 sm:gap-14 sm:pb-14">
        <div className="rise mx-auto max-w-3xl pb-2 pt-10 text-center sm:pt-20">
          <h1 className="text-balance text-[2.3rem] font-bold leading-[1.05] tracking-[-0.04em] text-[#f4efe8] sm:text-[4.25rem]">
            Turn a vague client request into <span className="block text-[#e2733f]">a clear project brief</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-pretty text-base leading-relaxed text-[#dcd4ca] sm:mt-8 sm:text-xl">
            Paste what the client sent. BriefReady lists what is <b className="font-semibold text-[#f4efe8]">confirmed</b>, what is{" "}
            <b className="font-semibold text-[#f4efe8]">unclear</b> and what is <b className="font-semibold text-[#f4efe8]">missing</b>, so you know what to ask before you start.
          </p>
        </div>

        <Section id="input" step={1} title="Paste the client's request" hint="Chat message, email or notes, or attach a document. Up to 12,000 characters.">
          <label htmlFor="request" className="sr-only">
            Project request
          </label>
          <AutoTextarea
            id="request"
            value={text}
            onChange={(v) => setText(v.slice(0, MAX_INPUT_CHARS))}
            minRows={5}
            placeholder={"Example: Build a modern website quickly"}
            className="min-h-32 text-[15px]"
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") run(text);
            }}
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant="primary" onClick={() => run(text)} disabled={!text.trim()}>
              Review request
            </Button>
            <Button onClick={reset} disabled={!text && !hasResult}>
              Clear
            </Button>
            <input ref={fileRef} type="file" accept=".pdf,.docx,.txt,.md" className="hidden" onChange={attach} />
            <Button onClick={() => fileRef.current?.click()} disabled={reading}>
              {reading ? "Reading file..." : "Attach PDF / doc"}
            </Button>
            <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} className="h-4 w-4 rounded border-slate-400 accent-[#e2733f]" />
              Add an AI reading pass
            </label>
            <span className="text-xs text-slate-500">
              <span className="font-mono">{text.length}/{MAX_INPUT_CHARS}</span> · Ctrl+Enter to review
            </span>
          </div>
          {useAi && (
            <p className="mt-2 text-xs text-slate-500">
              The AI pass sends the request text, including text extracted from an attachment, to Mistral (Groq as fallback) for this one review. Turn it off for a rules-only review. Your draft stays in this browser.
            </p>
          )}
          {fileError && <p className="mt-3 text-sm font-semibold text-red-800">{fileError}</p>}
          {fileNote && <p className="mt-3 text-sm font-medium text-slate-600">{fileNote}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Try an example</span>
            {EXAMPLES.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => {
                  setText(ex.text);
                  run(ex.text);
                }}
                className="rounded-full border border-orange-600/30 bg-orange-600/[0.06] px-3.5 py-1.5 text-xs font-medium text-orange-700 transition hover:bg-orange-600 hover:text-black focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
              >
                {ex.title}
              </button>
            ))}
          </div>
        </Section>
      </div>
      </div>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-5 pb-16 pt-8 sm:gap-8">

        {hasResult && outputs && (
          <>
            <Section
              id="review"
              step={2}
              title="Review"
              hint="Highlighted words are quoted from the original. Click a card or a highlight to find it."
              actions={
                <span className="font-mono text-xs text-slate-600" aria-live="polite">
                  {counts.confirmed} confirmed, {counts.unclear} unclear, {counts.missing} missing
                </span>
              }
            >
              <div className="mb-6 rounded-xl border border-orange-600/25 bg-orange-600/[0.05] p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">
                    Brief readiness <span className="ml-2 text-4xl font-semibold tabular-nums tracking-[-0.04em] text-orange-600">{score.percent}%</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {score.settled} of {score.total} points need no follow-up
                  </p>
                </div>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={score.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Brief readiness">
                  <div className="h-full rounded-full bg-[#e2733f] transition-all duration-700 ease-out" style={{ width: `${score.percent}%` }} />
                </div>
                {areas.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {areas.map((a) => (
                      <span
                        key={a.key}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${
                          a.status === "settled" ? "bg-orange-600/10 text-orange-700 ring-orange-600/30" : "text-slate-500 ring-slate-200"
                        }`}
                      >
                        {a.status === "settled" ? "\u2713" : "\u2022"} {a.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="mb-4">
                <div className="mb-1 flex items-center gap-3 text-xs text-slate-500">
                  <span>
                    <mark className="hl hl-confirmed">confirmed</mark>
                  </span>
                  <span>
                    <mark className="hl hl-unclear">unclear</mark>
                  </span>
                  <span>Original request</span>
                </div>
                <Highlighted text={analyzed} items={items} activeId={active} onPick={pick} />
              </div>
              <p className="mb-3 text-xs text-slate-600" role="status">
                {ai === "running" && "AI reading pass running. The built-in review is already shown and stays valid."}
                {ai === "off" && "AI pass is off. Built-in rules only."}
                {(ai === "done" || ai === "failed") && aiNote}
              </p>
              <ReviewColumns items={items} activeId={active} onPick={pick} onRemove={remove} />
              {stale && (
                <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-amber-400/10 p-3 text-sm text-amber-300 ring-1 ring-amber-400/30">
                  The review changed after you edited the brief. Your edits are kept.
                  <Button onClick={() => rebuild(analyzed, items)}>Rebuild the brief from the review (replaces edits)</Button>
                </div>
              )}
            </Section>

            <Section
              tone="orange"
              id="brief"
              step={3}
              title="Brief"
              hint="Only confirmed details are written in. Anything else says To be confirmed. Edit any field."
              actions={
                <>
                  <Button onClick={() => doCopy("Brief", briefMarkdown(outputs.brief))}>Copy brief</Button>
                  <Button onClick={() => download("project-brief.md", fullMarkdown(outputs))}>Download .md</Button>
                </>
              }
            >
              <BriefEditor sections={outputs.brief} onChange={(brief) => edit({ brief })} />
            </Section>

            <Section
              id="checklist"
              step={4}
              title="Deliverables checklist"
              hint="Confirmed items come from the request. To be confirmed items need the client's answer."
              actions={<Button onClick={() => doCopy("Checklist", checklistText(outputs.checklist))}>Copy checklist</Button>}
            >
              <ChecklistEditor list={outputs.checklist} onChange={(checklist) => edit({ checklist })} />
            </Section>

            <Section
              tone="orange"
              id="questions"
              step={5}
              title="Questions for the client"
              hint="Most important first. Edit, reorder or remove, then copy a message ready to send."
              actions={
                <>
                  <Button variant="primary" onClick={() => doCopy("Message", questionsMessage(outputs.questions))} disabled={!outputs.questions.length}>
                    Copy message to client
                  </Button>
                  <Button onClick={() => doCopy("Questions", outputs.questions.map((q, i) => `${i + 1}. ${q.text}`).join("\n"))} disabled={!outputs.questions.length}>
                    Copy list only
                  </Button>
                </>
              }
            >
              {outputs.questions.length === 0 && <p className="mb-3 text-sm text-slate-600">Nothing needs asking. The request settles the main decisions.</p>}
              <QuestionEditor list={outputs.questions} onChange={(questions) => edit({ questions })} />
            </Section>

            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => doCopy("Everything", fullMarkdown(outputs))}>
                Copy everything
              </Button>
              <Button onClick={reset}>Start a new request</Button>
            </div>
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-[#161412]">
        <div className="mx-auto max-w-6xl px-5 py-6 text-xs leading-relaxed text-slate-500">
          Your request and edits stay in this browser (local storage). Nothing is saved on the server. Attached files are read in your browser and are never
          uploaded. If the AI pass is on, only the text in the request box (including text extracted from an attached file) is sent to the review API and to
          Mistral, with Groq as a fallback if Mistral fails, for that one request. The model can only add a point if it quotes your text exactly.
        </div>
      </footer>

      <div aria-live="polite" role="status" className={`pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2.5 text-sm text-black shadow-xl ring-1 ring-white/10 transition ${toast ? "opacity-100" : "opacity-0"}`}>
        {toast}
      </div>
    </div>
  );
}
