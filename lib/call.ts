/**
 * Turning a recorded call into the same text a pasted request produces.
 *
 * The recording is cut into segments and each one is transcribed on its own.
 * These helpers keep the wording and the failure messages in one place so the
 * page and the API agree on what happened.
 */

/** One recorded segment has to stay well under the transcription limit. */
export const TRANSCRIBE_MAX_BYTES = 24 * 1024 * 1024;

export interface TranscribeReply {
  ok: boolean;
  text?: string;
  reason?: string;
  detail?: string;
}

/** Plain wording for a transcription status code. */
export function transcribeStatusNote(status: number): string {
  if (status === 401) return "key rejected";
  if (status === 402) return "no credit on the account";
  if (status === 403) return "access refused";
  if (status === 413) return "segment too large";
  if (status === 429) return "rate limited";
  if (status >= 500) return "provider error";
  return `error ${status}`;
}

/** The code the page switches on. */
export function transcribeReason(status: number): "rate-limited" | "too-large" | "provider-error" {
  if (status === 429) return "rate-limited";
  if (status === 413) return "too-large";
  return "provider-error";
}

/** What to tell the user when a segment could not be transcribed. */
export function transcribeFailureNote(reason?: string | null, detail?: string | null): string {
  const extra = (detail ?? "").trim();
  if (reason === "no-key") return "Transcription is not set up on this server.";
  if (reason === "rate-limited") return "Transcription is busy right now; some of the call may be missing.";
  if (reason === "too-large") return "A part of the recording was too large to transcribe.";
  return `Transcription failed${extra ? ` (${extra})` : ""}.`;
}

/** Joins the transcribed segments into one request, without empty gaps. */
export function assembleTranscript(parts: string[]): string {
  return parts
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .trim();
}

/** The line shown under the box after a call, so the source of the text is clear. */
export function callSummaryNote(durationMs: number, segments: number, failed: number, when: Date): string {
  const minutes = Math.max(1, Math.round(durationMs / 60_000));
  const at = when.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const parts = [`Transcript of a ${minutes}-minute call on ${at}`, `${segments} part${segments === 1 ? "" : "s"} transcribed`];
  if (failed > 0) parts.push(`${failed} part${failed === 1 ? "" : "s"} could not be transcribed`);
  parts.push("speakers are not separated");
  return `${parts.join(" · ")}.`;
}

/** Why the microphone did not start, in words a stranger can act on. */
export function microphoneErrorNote(name: string): string | null {
  if (name === "NotAllowedError" || name === "SecurityError") return "Microphone access was blocked. Allow it for this site in the browser, then start again.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone was found on this device.";
  if (name === "NotReadableError") return "The microphone is already in use by another app. Close it and try again.";
  return null;
}
