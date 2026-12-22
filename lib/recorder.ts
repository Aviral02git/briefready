/**
 * Call recording, in the browser only.
 *
 * The microphone, and the meeting tab's audio when the browser lets a tab share
 * it, are mixed into one stream and cut into short segments. Each segment is a
 * complete audio file, so it can be transcribed on its own while the call goes
 * on. Nothing is uploaded except those segments, and nothing is stored on a
 * server.
 */

/** Length of one recorded segment. Short enough to transcribe while the call runs. */
export const CALL_SEGMENT_MS = 30_000;
/** A call is capped so the browser and the free transcription tier stay comfortable. */
export const CALL_MAX_MS = 20 * 60_000;
export { TRANSCRIBE_MAX_BYTES } from "./call";

const MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];

export interface RecorderHandlers {
  onSegment: (blob: Blob, index: number) => void;
  onError: (message: string) => void;
  onStop: () => void;
}

export class CallRecorder {
  private ctx: AudioContext | null = null;
  private dest: MediaStreamAudioDestinationNode | null = null;
  private sources: MediaStream[] = [];
  private rec: MediaRecorder | null = null;
  private timer: number | null = null;
  private capTimer: number | null = null;
  private stopped = false;
  private index = 0;
  private handlers: RecorderHandlers;
  startedAt = 0;

  constructor(handlers: RecorderHandlers) {
    this.handlers = handlers;
  }

  /** Asks for the microphone, and for a shared tab's audio when asked. */
  async start(tabAudio: boolean): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      throw new Error("This browser cannot record audio. Chrome, Edge or Safari on a recent version can.");
    }
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    this.sources.push(mic);
    if (tabAudio) {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      if (display.getAudioTracks().length === 0) {
        display.getTracks().forEach((t) => t.stop());
        this.release();
        throw new Error("That tab was shared without its audio. Share the meeting tab again and tick \"Share tab audio\".");
      }
      // The picture is not needed once the audio is in; keeping it would record the screen.
      display.getVideoTracks().forEach((t) => t.stop());
      this.sources.push(display);
    }

    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) throw new Error("This browser cannot mix the audio sources.");
    this.ctx = new Ctx();
    this.dest = this.ctx.createMediaStreamDestination();
    for (const stream of this.sources) {
      this.ctx.createMediaStreamSource(stream).connect(this.dest);
    }
    this.stopped = false;
    this.index = 0;
    this.startedAt = Date.now();
    this.cycle();
    this.capTimer = window.setTimeout(() => this.stop(), CALL_MAX_MS);
  }

  /** Records one segment, then starts the next one until stop(). */
  private cycle(): void {
    if (this.stopped || !this.dest) return;
    const mime = MIME_TYPES.find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(this.dest.stream, mime ? { mimeType: mime } : undefined);
    const chunks: BlobPart[] = [];
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    rec.onerror = () => this.handlers.onError("The recorder stopped unexpectedly. The transcript so far is kept.");
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      // A segment under 2 KB is silence or a restart; sending it would waste a request.
      if (blob.size > 2000) this.handlers.onSegment(blob, this.index++);
      if (!this.stopped) this.cycle();
    };
    rec.start();
    this.rec = rec;
    this.timer = window.setTimeout(() => {
      if (rec.state === "recording") rec.stop();
    }, CALL_SEGMENT_MS);
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    if (this.timer) window.clearTimeout(this.timer);
    if (this.capTimer) window.clearTimeout(this.capTimer);
    this.timer = null;
    this.capTimer = null;
    if (this.rec && this.rec.state !== "inactive") this.rec.stop();
    this.release();
    this.handlers.onStop();
  }

  private release(): void {
    for (const s of this.sources) s.getTracks().forEach((t) => t.stop());
    this.sources = [];
    if (this.ctx) {
      const ctx = this.ctx;
      ctx.close().catch(() => undefined);
    }
    this.ctx = null;
    this.dest = null;
  }
}

/** mm:ss for the timer shown while recording. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
