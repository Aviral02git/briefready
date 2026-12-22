import { NextResponse } from "next/server";
import { TRANSCRIBE_MAX_BYTES, transcribeReason, transcribeStatusNote } from "@/lib/call";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const MODELS = ["whisper-large-v3-turbo", "whisper-large-v3"];

/** Transcription is the expensive call, so it is limited harder than the review. */
const WINDOW_MS = 10 * 60_000;
const MAX_PER_WINDOW = 80;
const hits = new Map<string, number[]>();

function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 2_000) {
    for (const [key, times] of hits) if (!times.some((t) => now - t < WINDOW_MS)) hits.delete(key);
  }
  return recent.length > MAX_PER_WINDOW;
}

export async function POST(req: Request) {
  const key = process.env.GROQ_API_KEY;
  if (!key) return NextResponse.json({ ok: false, reason: "no-key", text: "" });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return NextResponse.json({ ok: false, reason: "rate-limited", text: "" });

  let file: File | null = null;
  try {
    const form = await req.formData();
    const value = form.get("audio");
    if (value instanceof File) file = value;
  } catch {
    return NextResponse.json({ ok: false, reason: "provider-error", detail: "no audio in the request", text: "" });
  }
  if (!file || file.size === 0) return NextResponse.json({ ok: false, reason: "provider-error", detail: "no audio in the request", text: "" });
  if (file.size > TRANSCRIBE_MAX_BYTES) return NextResponse.json({ ok: false, reason: "too-large", text: "" });

  const bytes = await file.arrayBuffer();
  let lastNote = "";
  let lastStatus = 0;
  for (const model of MODELS) {
    const body = new FormData();
    body.append("file", new File([bytes], "call.webm", { type: file.type || "audio/webm" }));
    body.append("model", model);
    body.append("response_format", "json");
    body.append("temperature", "0");
    const res = await fetch(GROQ_URL, { method: "POST", headers: { authorization: `Bearer ${key}` }, body });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      const text = typeof data?.text === "string" ? data.text.trim() : "";
      return NextResponse.json({ ok: true, text });
    }
    lastStatus = res.status;
    lastNote = transcribeStatusNote(res.status);
    // A missing model is worth trying the next one; a rate limit is not.
    if (res.status !== 400 && res.status !== 404) break;
  }
  return NextResponse.json({ ok: false, reason: transcribeReason(lastStatus), detail: lastNote, text: "" });
}
