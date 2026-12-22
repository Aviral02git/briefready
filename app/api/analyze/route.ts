import { NextResponse } from "next/server";
import { analyze } from "@/lib/analyze";
import { aiReview } from "@/lib/ai";
import { MAX_INPUT_CHARS } from "@/lib/extract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CHARS = MAX_INPUT_CHARS;
const hits = new Map<string, number[]>();

/** Small per-IP limit so a shared free-tier key is not drained. Nothing is stored. */
function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  // Keep the map from growing for the life of a long-running instance.
  if (hits.size > 2_000) {
    for (const [key, times] of hits) {
      if (!times.some((t) => now - t < 60_000)) hits.delete(key);
    }
  }
  return recent.length > 12;
}

/** The client only needs to know which kind of failure it was, not the raw status. */
function clientReason(reason: string | undefined): string {
  if (!reason) return "provider-error";
  if (reason === "no-key") return "no-key";
  if (reason === "timeout") return "timeout";
  return "provider-error";
}

export async function POST(req: Request) {
  let text = "";
  try {
    const body = await req.json();
    text = typeof body?.text === "string" ? body.text : "";
  } catch {
    return NextResponse.json({ error: "Send JSON with a text field." }, { status: 400 });
  }
  text = text.trim();
  if (!text) return NextResponse.json({ error: "Paste a project request first." }, { status: 400 });
  if (text.length > MAX_CHARS) {
    return NextResponse.json({ error: `Please keep the request under ${MAX_CHARS} characters.` }, { status: 413 });
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) {
    return NextResponse.json({ ai: false, reason: "rate-limited", retryAfterSeconds: 60, items: [] });
  }
  // The rule engine result is the base. The model only adds items that carry a verified quote.
  const base = analyze(text);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);
  const result = await aiReview(text, base, ctrl.signal);
  clearTimeout(timer);
  return NextResponse.json(
    {
      ai: result.ok,
      reason: result.ok ? null : clientReason(result.reason),
      // Naming what each provider did lets the app say why the pass did not run
      // instead of a bare "unavailable".
      detail: result.ok ? null : result.detail ?? null,
      provider: result.provider ?? null,
      dropped: result.dropped,
      items: result.items,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
