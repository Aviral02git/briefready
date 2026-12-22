# BriefReady

Paste a vague project request, attach the client's PDF or document, or record the call and let the transcript in, and get a draft brief you can edit and send.

Paste one message, or the whole client thread. BriefReady separates what the client **confirmed** from what is **unclear** and what is **missing**. Every confirmed or unclear point quotes the client's own words. The brief is written only from confirmed details; everything else reads "To be confirmed". It also builds a deliverables checklist and a short, prioritised list of questions you can copy and send, as a message or as an answer link the client fills in. A **brief readiness** score at the top of the review shows the share of points that need no follow-up, with a chip per decision area (deadline, budget, design, hosting, payment terms, ...) that is settled or still open.

Live app (Cloudflare Workers): https://briefready.04aviral-mishra.workers.dev

Backup host (Render, may be slow on first load): https://briefready.onrender.com

![BriefReady reviewing a request: readiness score, decision-area coverage, quoted highlights and the confirmed/unclear/missing columns](docs/screenshot.png)

Example input: `Build a modern website quickly`

- **Confirmed:** a website is wanted.
- **Unclear:** "modern" (no reference), "quickly" (no date).
- **Missing:** pages and features, content owner, deadline, budget, definition of done, and more.

## How it works

1. **Rule engine** (`lib/analyze.ts`, `lib/lexicon.ts`). Runs in the browser, so the review appears instantly and works without any server call. It reads deliverables, features, counts, dates, budgets, technology, responsibilities, constraints, and contact details or links shared in the request, flags vague wording from a lexicon, and checks a list of decisions every project needs (scope, exclusions, deadline, budget, content owner, definition of done, platform, design direction, revisions, hosting, payment terms). It also catches references to context outside the message ("as discussed"), comparisons with no baseline ("faster than it is now"), and a redesign request that never shares the current version. Requests written in Hinglish (romanized Hindi-English) are covered too: urgency ("jaldi"), price feelings ("budget zyada nahi", "sasta"), quality words ("acchi si", "badhiya"), open-ended lists ("wagera"), relative timing ("agle mahine"), festival deadlines ("before Diwali", "by Eid"), "se"/"tak" budget amounts ("15000-20000 rupees", "5k tak") and a bare "app" (which raises the platform question instead of assuming mobile) are all understood. Some decisions depend on the type of work, for example a mobile app needs iOS or Android, a logo needs concepts and file formats.
2. **Language model pass** (`lib/ai.ts`, `app/api/analyze/route.ts`). Optional. A hosted model (Groq `openai/gpt-oss-120b`, then `qwen/qwen3.8-27b`, with Mistral `mistral-small-latest` and `open-mistral-nemo` as the second provider) re-reads the request and proposes more points. `lib/merge.ts` verifies the output: a confirmed or unclear point is kept only if its quote is found in the pasted text (case and spacing ignored), and every number stated in the point must match that quote, so an invented budget or date is dropped even with a real quote attached. Anything else is dropped. The model can add an absence ("missing") but a fact must trace back to the source text. Quote matching checks presence and numbers, not full semantic correctness; the review screen is built for a human to confirm before anything is sent. The order is Groq, then Mistral if Groq fails, then rules-only. A provider that answers with a billing or permission error is skipped for the life of the running instance instead of being retried on every request. When no provider answers, the app says which one failed and why, offers to try the pass again, and keeps the rule-based review on screen.
3. **Attached documents** (`lib/extract.ts`). A PDF, DOCX, TXT or MD file (up to 5 MB, PDFs up to 30 pages) is read in the browser. The extracted text is added to the request box, where it can be edited, and goes through the same review. The input limit is 12,000 characters.
4. **Outputs** (`lib/derive.ts`). The brief, checklist and questions are generated from the final list of points. Related questions are merged (a vague "ASAP" and a missing deadline become one question), and low priority questions are grouped into one line so the list stays short.

The pasted request and all edits stay in the browser (local storage). The server stores nothing.

## Round 3 improvements

**1. Thread intelligence, on top of a brief history.** Paste an entire client conversation (a WhatsApp export, email replies, `Name:` chat lines, "On ... wrote:" chains or `---` separated blocks). `lib/thread.ts` splits it into messages with a speaker and keeps every message's exact character range, so each point in the review is attributed to the message and speaker that stated it, and the highlight still points at the original words. Header lines are blanked out of the analysed text (same length, so offsets do not move), which stops a WhatsApp timestamp from being read as the project deadline. `lib/conflicts.ts` then compares the messages: a decision stated twice with different values (budget, deadline, platform, counts, deliverable, design reference) or something asked for and later ruled out becomes a **change of mind**, shown side by side with both quotes and both speakers, and the earlier point is reopened with a question asking which one stands. The brief history (`lib/history.ts`, local storage, 20 entries, reopen and delete) is the foundation: a saved review is what a re-review compares against.

**2. Client answer link, full round-trip.** The open questions become a link (`/ask#...`) that carries them in the URL fragment, so nothing reaches a server and the client needs no account. On that page the client answers in their own words and gets a short code back; pasting the code into the app (`lib/answers.ts`) maps every answer to the question it answers, turns that point Confirmed with the client's words as the quote, adds any other decision the answer settles, and the readiness score rises. A non-answer ("not sure") stays open with a note instead of pretending it was settled.

**3. Re-review diff.** Reopen a saved brief, paste the updated request and review again. `lib/diff.ts` compares the two reviews point by point: points that are still settled and whose words still appear in the request are carried over, a decision stated with a new value is reopened with both versions quoted ("Earlier you confirmed Rs 40,000; the request now says Rs 25,000"), points the client confirmed through the answer link keep standing unless the request states a new value, and new or closed points are listed. The panel shows the counts and the before/after quotes.

## Recording a client call (v0.2)

The recorder is a way to get the same review from a spoken call. It asks for the microphone, and optionally for the audio of the meeting tab the user shares, mixes the two in the browser, and cuts the audio into 30-second parts. Each part is transcribed by `app/api/transcribe/route.ts` through Groq's Whisper model and the text is joined as the call goes on. When the call ends the transcript lands in the request box and goes through the same rule engine and model pass as pasted text, so the Confirmed / Unclear / Missing review, the readiness score, the questions and the brief all work on it.

- Consent comes first: the recorder will not start until the user ticks that everyone on the call has been told and agreed.
- `lib/recorder.ts` holds the recording, `lib/call.ts` the transcript assembly and the failure wording, `components/CallPanel.tsx` the panel.
- A call is capped at 20 minutes and a part at 24 MB. Speakers are not separated, because Whisper transcribes without diarisation, so the transcript reads as one long message. Cross-talk and speakerphones lower the accuracy.
- A bot that joins a Meet or Zoom call on its own is not part of this build. That needs a meeting app on the platform's marketplace, an OAuth verification, and per-minute compute.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # 176 tests: rule engine, derivation, quote verification, extraction, thread parsing, conflicts, answer link, re-review diff, history, call transcript
npm run build && npm start
```

Optional: set `GROQ_API_KEY` (and optionally `MISTRAL_API_KEY` as the second provider, see `.env.example`) to turn on the model pass. `BRIEFREADY_MODEL` overrides the model name. Without keys the app runs rules-only.

### Deploy to Cloudflare Workers (free plan)

```bash
npm run build:cf                                   # OpenNext build into .open-next/
npx wrangler secret put GROQ_API_KEY              # optional, also MISTRAL_API_KEY
npm run deploy:cf                                  # needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID
```

Render can deploy the same repo from `render.yaml` (set the same environment variables there). The per-IP rate limit is in memory, so on Workers it resets per isolate and is a soft limit.

## Stack

Next.js (App Router), TypeScript, Tailwind CSS, Vitest. No database. Deployed on Cloudflare Workers via OpenNext (`npm run deploy:cf`, `wrangler.jsonc`); Render (`render.yaml`) is kept as a backup.

Template: the project was started from `create-next-app` and nothing else was reused.

## Team

- Aviral Mishra: product, rule engine, model pass, document extraction, tests, deployment, docs.
- Akhilesh Kumar: UI refinement (theme, layout, attach control, footer copy) and usability testing.

The commit history shows who changed what.

## Limits

- The rule engine reads English. Mixed or other languages fall back to the model pass.
- It does not follow links in the request. Attached PDF, DOCX, TXT or MD files (up to 5 MB) are read in the browser; scanned PDFs are not supported and text over 12,000 characters is cut with a note.

## Privacy

- The pasted request, the thread, the saved briefs and the client's answers stay in the browser (local storage). The server stores nothing.
- The answer link carries the questions in its own fragment; the client's answers only come back as a code you paste in.
- Attached files are parsed locally in the browser and never uploaded. Only the extracted text goes to the review API and, if the AI pass is on, to Groq (Mistral as the second provider) for that request. Turn the model pass off with the checkbox on the page.
- A recorded call is cut into short parts in the browser. Each part is sent to the app's own transcription route and on to Groq's Whisper model, and only the text comes back. No audio is stored on a server, and the recording never leaves the browser as a file.

