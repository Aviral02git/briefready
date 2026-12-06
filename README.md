# BriefReady

Paste a vague project request, or attach the client's PDF or document, and get a draft brief you can edit and send.

BriefReady separates what the client **confirmed** from what is **unclear** and what is **missing**. Every confirmed or unclear point quotes the client's own words. The brief is written only from confirmed details; everything else reads "To be confirmed". It also builds a deliverables checklist and a short, prioritised list of questions you can copy and send. A **brief readiness** score at the top of the review shows the share of points that need no follow-up, with a chip per decision area (deadline, budget, design, hosting, payment terms, ...) that is settled or still open.

Live app (Cloudflare Workers): https://briefready.04aviral-mishra.workers.dev

Backup host (Render, may be slow on first load): https://briefready.onrender.com

![BriefReady reviewing a request: readiness score, decision-area coverage, quoted highlights and the confirmed/unclear/missing columns](docs/screenshot.png)

Example input: `Build a modern website quickly`

- **Confirmed:** a website is wanted.
- **Unclear:** "modern" (no reference), "quickly" (no date).
- **Missing:** pages and features, content owner, deadline, budget, definition of done, and more.

## How it works

1. **Rule engine** (`lib/analyze.ts`, `lib/lexicon.ts`). Runs in the browser, so the review appears instantly and works without any server call. It reads deliverables, features, counts, dates, budgets, technology, responsibilities, constraints, and contact details or links shared in the request, flags vague wording from a lexicon, and checks a list of decisions every project needs (scope, exclusions, deadline, budget, content owner, definition of done, platform, design direction, revisions, hosting, payment terms). It also catches references to context outside the message ("as discussed"), comparisons with no baseline ("faster than it is now"), and a redesign request that never shares the current version. Requests written in Hinglish (romanized Hindi-English) are covered too: urgency ("jaldi"), price feelings ("budget zyada nahi", "sasta"), quality words ("acchi si", "badhiya"), open-ended lists ("wagera"), relative timing ("agle mahine"), festival deadlines ("before Diwali", "by Eid"), "se"/"tak" budget amounts ("15000-20000 rupees", "5k tak") and a bare "app" (which raises the platform question instead of assuming mobile) are all understood. Some decisions depend on the type of work, for example a mobile app needs iOS or Android, a logo needs concepts and file formats.
2. **Language model pass** (`lib/ai.ts`, `app/api/analyze/route.ts`). Optional. A hosted model (Mistral `mistral-small-latest`, then `open-mistral-nemo`, with Groq open-weight models as a second provider) re-reads the request and proposes more points. `lib/merge.ts` verifies the output: a confirmed or unclear point is kept only if its quote is found in the pasted text (case and spacing ignored), and every number stated in the point must match that quote, so an invented budget or date is dropped even with a real quote attached. Anything else is dropped. The model can add an absence ("missing") but a fact must trace back to the source text. Quote matching checks presence and numbers, not full semantic correctness; the review screen is built for a human to confirm before anything is sent. The order is Mistral, then Groq if Mistral fails, then rules-only. If no key is set, or the calls fail or time out, the app keeps the rule-based review.
3. **Attached documents** (`lib/extract.ts`). A PDF, DOCX, TXT or MD file (up to 5 MB, PDFs up to 30 pages) is read in the browser. The extracted text is added to the request box, where it can be edited, and goes through the same review. The input limit is 12,000 characters.
4. **Outputs** (`lib/derive.ts`). The brief, checklist and questions are generated from the final list of points. Related questions are merged (a vague "ASAP" and a missing deadline become one question), and low priority questions are grouped into one line so the list stays short.

The pasted request and all edits stay in the browser (local storage). The server stores nothing.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # 113 tests: rule engine, derivation, quote verification, extraction
npm run build && npm start
```

Optional: set `MISTRAL_API_KEY` (and optionally `GROQ_API_KEY` as the fallback, see `.env.example`) to turn on the model pass. `BRIEFREADY_MODEL` overrides the model name. Without keys the app runs rules-only.

### Deploy to Cloudflare Workers (free plan)

```bash
npm run build:cf                                   # OpenNext build into .open-next/
npx wrangler secret put MISTRAL_API_KEY            # optional, also GROQ_API_KEY
npm run deploy:cf                                  # needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID
```

Render can deploy the same repo from `render.yaml` (set the same environment variables there). The per-IP rate limit is in memory, so on Workers it resets per isolate and is a soft limit.

## Stack

Next.js (App Router), TypeScript, Tailwind CSS, Vitest. No database. Deployed on Cloudflare Workers via OpenNext (`npm run deploy:cf`, `wrangler.jsonc`); Render (`render.yaml`) is kept as a backup.

Template: the project was started from `create-next-app` and nothing else was reused.

## Planned for Round 3

1. **Thread intelligence.** First building block: a browser-local brief history, so past reviews can be listed, reopened and deleted (local storage, no account). On top of it, paste an entire client thread and BriefReady attributes every statement to its message and speaker, surfacing changes of mind and contradictions with the conflicting lines quoted side by side.
2. **Client answer link, full round-trip.** A link carries the open questions in its URL fragment; the client's replies paste back and mark each point Confirmed with the client's own words as the verified quote.
3. **Re-review diff.** An updated request is compared against the saved review: prior Confirmed points stay, and questions open only for what is new or altered.

## Team

- Aviral Mishra: product, rule engine, model pass, document extraction, tests, deployment, docs.
- Akhilesh Kumar: UI refinement (theme, layout, attach control, footer copy) and usability testing.

The commit history shows who changed what.

## Limits

- The rule engine reads English. Mixed or other languages fall back to the model pass.
- It does not follow links in the request. Attached PDF, DOCX, TXT or MD files (up to 5 MB) are read in the browser; scanned PDFs are not supported and text over 12,000 characters is cut with a note.

## Privacy

- The pasted request and edits stay in the browser (local storage). The server stores nothing.
- Attached files are parsed locally in the browser and never uploaded. Only the extracted text goes to the review API and, if the AI pass is on, to Mistral (Groq as fallback if Mistral fails) for that request. Turn the model pass off with the checkbox on the page.
