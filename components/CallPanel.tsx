"use client";

import { useEffect, useRef, useState } from "react";
import { assembleTranscript, callSummaryNote, microphoneErrorNote, transcribeFailureNote } from "@/lib/call";
import { CALL_MAX_MS, CallRecorder, formatDuration } from "@/lib/recorder";
import { Button } from "./ui";

/**
 * Record a client call in this tab and turn it into the request text.
 *
 * The microphone, and the meeting tab's audio when the browser shares it, are
 * recorded locally in short parts. Each part is transcribed as it ends, so the
 * words appear while the call goes on. Nothing is stored on a server.
 */
export function CallPanel({ onDone }: { onDone: (text: string, note: string) => void }) {
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [tabAudio, setTabAudio] = useState(true);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");

  const recorder = useRef<CallRecorder | null>(null);
  const parts = useRef<string[]>([]);
  const failed = useRef(0);
  const pending = useRef(0);
  const stopped = useRef(false);
  const startedAt = useRef(0);

  function finish() {
    const text = assembleTranscript(parts.current);
    setRecording(false);
    setStatus("");
    recorder.current = null;
    if (!text) {
      setError("Nothing was transcribed from that call. Check the microphone, and share the meeting tab with its audio.");
      return;
    }
    const note = callSummaryNote(Date.now() - startedAt.current, parts.current.length, failed.current, new Date());
    onDone(text, note);
  }

  async function transcribe(blob: Blob) {
    pending.current += 1;
    setStatus(`Transcribing part ${parts.current.length + pending.current}...`);
    try {
      const form = new FormData();
      form.append("audio", blob, "call.webm");
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      const data = await res.json();
      if (data.ok && typeof data.text === "string" && data.text.trim()) {
        parts.current.push(data.text.trim());
        setPreview(assembleTranscript(parts.current).slice(-700));
        setStatus(`Transcribing part ${parts.current.length + pending.current}...`);
      } else {
        failed.current += 1;
        setStatus(transcribeFailureNote(data.reason, data.detail));
      }
    } catch {
      failed.current += 1;
      setStatus("A part of the call could not be sent for transcription.");
    } finally {
      pending.current -= 1;
      if (stopped.current && pending.current === 0) finish();
    }
  }

  async function start() {
    setError("");
    setPreview("");
    setStatus("Starting...");
    parts.current = [];
    failed.current = 0;
    pending.current = 0;
    stopped.current = false;
    const r = new CallRecorder({
      onSegment: (blob) => void transcribe(blob),
      onError: (m) => setError(m),
      onStop: () => {
        stopped.current = true;
        if (pending.current === 0) finish();
        else setStatus("Finishing the last parts of the call...");
      },
    });
    recorder.current = r;
    try {
      await r.start(tabAudio);
      startedAt.current = Date.now();
      setRecording(true);
      setElapsed(0);
      setStatus("Listening. Parts are transcribed as they end.");
    } catch (e) {
      recorder.current = null;
      setRecording(false);
      setStatus("");
      const name = e instanceof DOMException ? e.name : "";
      setError(microphoneErrorNote(name) ?? (e instanceof Error && e.message ? e.message : "Could not start recording."));
    }
  }

  useEffect(() => {
    if (!recording) return;
    const t = window.setInterval(() => setElapsed(Date.now() - startedAt.current), 1000);
    return () => window.clearInterval(t);
  }, [recording]);

  useEffect(() => {
    return () => {
      if (recorder.current) recorder.current.stop();
    };
  }, []);

  return (
    <div className="mt-4 rounded-xl border border-orange-600/25 bg-orange-600/[0.04] p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium text-slate-900">On a call with the client?</span>
        <Button onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? "Hide the recorder" : "Record the call"}
        </Button>
      </div>

      {open && (
        <div className="mt-3 flex flex-col gap-3 text-sm">
          <p className="max-w-2xl leading-relaxed text-slate-600">
            Keep this tab open during the call. BriefReady writes down what is said and turns it into the same review you get from pasted text.
          </p>

          <label className="flex items-start gap-2 text-slate-700">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-400 accent-[#e2733f]"
            />
            <span>I have told everyone on the call that it is being recorded and transcribed, and they agreed.</span>
          </label>

          <label className="flex items-start gap-2 text-slate-700">
            <input
              type="checkbox"
              checked={tabAudio}
              onChange={(e) => setTabAudio(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-400 accent-[#e2733f]"
            />
            <span>
              Also record the meeting tab&apos;s audio. For a call in this browser: pick the meeting tab and tick &ldquo;Share tab audio&rdquo; when the browser asks. Leave this off to
              record only your own microphone.
            </span>
          </label>

          <div className="max-w-2xl text-xs leading-relaxed text-slate-600">
            <p>The audio is cut into short parts and sent to Groq, a third-party model provider, only to turn it into text.</p>
            <p>BriefReady does not keep the audio, and nothing is saved on a server.</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {recording ? (
              <>
                <Button variant="primary" onClick={() => recorder.current?.stop()}>
                  Stop and review
                </Button>
                <span className="font-mono text-sm text-slate-700" aria-live="polite">
                  {formatDuration(elapsed)} / {formatDuration(CALL_MAX_MS)}
                </span>
              </>
            ) : (
              <Button variant="primary" onClick={() => void start()} disabled={!consent}>
                Start listening
              </Button>
            )}
            {!consent && !recording && <span className="text-xs text-slate-500">Tick the line above to start.</span>}
          </div>

          {status && (
            <p className="text-xs text-slate-600" role="status">
              {status}
            </p>
          )}
          {error && <p className="text-sm font-medium text-amber-300">{error}</p>}
          {preview && (
            <div className="rounded-lg border border-slate-200 bg-[#1b1917] p-3">
              <p className="mb-1 text-xs font-medium text-slate-500">What has been said so far</p>
              <p className="max-h-32 overflow-y-auto text-xs leading-relaxed text-slate-700">{preview}</p>
            </div>
          )}
          <p className="text-xs text-slate-500">
            A call is capped at {Math.round(CALL_MAX_MS / 60_000)} minutes here. Speakers are not separated, so the transcript reads as one long message. Poor audio, cross-talk and
            speakerphones lower the accuracy.
          </p>
        </div>
      )}
    </div>
  );
}
