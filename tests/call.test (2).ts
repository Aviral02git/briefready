import { describe, expect, it } from "vitest";
import { assembleTranscript, callSummaryNote, microphoneErrorNote, transcribeFailureNote, transcribeReason, transcribeStatusNote } from "../lib/call";
import { formatDuration } from "../lib/recorder";

describe("transcript of a recorded call", () => {
  it("joins the parts into one readable request", () => {
    expect(assembleTranscript(["  Hi, we need a bakery site.  ", "", "Budget is Rs 40,000 ."])).toBe("Hi, we need a bakery site. Budget is Rs 40,000.");
  });

  it("keeps nothing but whitespace when no part was transcribed", () => {
    expect(assembleTranscript(["", "   ", "\n"])).toBe("");
  });

  it("says where the text came from, and that speakers are not separated", () => {
    const note = callSummaryNote(9 * 60_000, 18, 0, new Date("2026-12-22T18:30:00"));
    expect(note).toContain("9-minute call");
    expect(note).toContain("18 parts transcribed");
    expect(note).toContain("speakers are not separated");
    expect(note).not.toContain("could not be transcribed");
  });

  it("admits the parts that failed instead of hiding them", () => {
    const note = callSummaryNote(60_000, 2, 1, new Date("2026-12-22T18:30:00"));
    expect(note).toContain("1 part could not be transcribed");
  });
});

describe("transcription failures", () => {
  it("turns a status into the code the page switches on", () => {
    expect(transcribeReason(429)).toBe("rate-limited");
    expect(transcribeReason(413)).toBe("too-large");
    expect(transcribeReason(500)).toBe("provider-error");
  });

  it("names the reason in plain words", () => {
    expect(transcribeStatusNote(402)).toBe("no credit on the account");
    expect(transcribeStatusNote(429)).toBe("rate limited");
  });

  it("tells the user what a failure means for the call", () => {
    expect(transcribeFailureNote("rate-limited")).toContain("busy");
    expect(transcribeFailureNote("no-key")).toContain("not set up");
    expect(transcribeFailureNote("provider-error", "rate limited")).toContain("rate limited");
  });
});

describe("the recording clock", () => {
  it("counts minutes and seconds", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(65_000)).toBe("1:05");
    expect(formatDuration(20 * 60_000)).toBe("20:00");
  });
});

describe("why the microphone did not start", () => {
  it("turns a browser error name into something the user can act on", () => {
    expect(microphoneErrorNote("NotAllowedError")).toContain("Allow it for this site");
    expect(microphoneErrorNote("NotFoundError")).toContain("No microphone");
    expect(microphoneErrorNote("NotReadableError")).toContain("another app");
    expect(microphoneErrorNote("SomethingElse")).toBeNull();
  });
});
