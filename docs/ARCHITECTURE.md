# Architecture and main technical decisions

## Flow

```
pasted request, or the whole thread
   |
   +-- lib/thread.ts (thread mode) --> messages[] (speaker + exact offsets), masked text
   |                                    |
   v                                    v
lib/analyze.ts  (rules, in the browser) --> items[] -- lib/thread.ts attributeItems (speaker, message)
   |                                          |
   |                                          +-- lib/conflicts.ts (changes of mind) --> reopen the earlier point
   |                                          |
   +--> POST /api/analyze --> lib/ai.ts --> model --> lib/merge.ts (quote check) --+
                                              |
                                              v
                          lib/diff.ts (re-review) --> lib/derive.ts --> brief, checklist, questions
                                              |
                          lib/history.ts (local storage) <-- every review is saved
                          lib/answers.ts --> /ask#... --> client's answers code --> Confirmed points
```

Every point is an `Item` (`lib/types.ts`): label (confirmed, unclear, missing), category, title, exact quote with start and end offsets, a short reason, a question for the client, and a priority.

## Decisions

**Rules first, model second.** The rule engine is deterministic and instant, and it runs in the browser. The review is complete and valid before any network call. The model pass is an add-on that can fail without breaking the product. This is the main reliability decision: a judge opening the link never waits on a free API tier.

**The model fills gaps, it does not repeat them.** A model point that quotes the same phrase as a rule point is dropped, and so is an absence the rules already raised in that decision area. An absence in an area that is only partly settled still gets through (a confirmed budget does not settle who pays when), which is where the model earns its place: the fixed lexicon cannot name every decision.

**Evidence is checked in code, not trusted.** The central risk of this product is showing a guess as a fact. So an item with the label confirmed or unclear is only shown if its quote is found in the pasted request (`lib/quote.ts`, ignoring case and spacing, returning the exact original slice). The model cannot confirm wording the rule engine already found vague. "Missing" items describe an absence, so they carry no quote.

**One data model drives everything.** The highlighted original, the three columns, the brief, the checklist and the questions are all derived from the same `items[]`. Removing a point in the review rebuilds the outputs, unless the user has already edited them, in which case the edits are kept and a rebuild button appears.

**Decisions depend on the type of work.** The missing-decision checks are context aware: a mobile app asks for iOS or Android, a logo asks for concepts and file formats, a store asks for payment and shipping, a dashboard asks for data sources. Generic gaps (deadline, budget, definition of done, revisions) apply to all.

**Short question list.** Questions are ordered by priority, a vague word and the matching missing decision are merged into one question, and low priority points are grouped into one line.

**No server storage.** State lives in local storage. The API route is stateless, limits input to 12,000 characters and rate limits per IP so a shared free key is not drained.

**Threads are parsed, not trusted.** `lib/thread.ts` splits a pasted conversation into messages and keeps each message's exact character range. Header lines (speakers, timestamps, `From:`/`Subject:`) are replaced by spaces of the same length before analysis, so a WhatsApp timestamp can never be read as the deadline and every offset still points at the original text. Attribution and highlighting therefore use the same numbers.

**A contradiction reopens a point, it does not hide one.** `lib/conflicts.ts` reports a decision stated twice with different values, or something asked for and later ruled out, with both quotes and both speakers. The earlier point is turned into an unclear point with a question asking which version stands, so the review can never present both as settled.

**The answer link carries its own state.** `lib/answers.ts` compresses the open questions into the URL fragment (`/ask#...`) and the client's answers into a short code. No server, no account, nothing stored. Applying the code replaces the open point in place with a confirmed one that quotes the client, so readiness moves for a reason that is visible in the review.

**A re-review keeps what is settled.** `lib/diff.ts` matches points across reviews by topic and decision area. A settled point is carried over only if its words still appear in the updated request; a changed value is reopened with both versions quoted; a point the client confirmed through the answer link keeps standing unless the request states a new value. Everything stays in local storage, so the no-database rule still holds.

## Services, models and libraries

- Next.js (App Router), React, TypeScript, Tailwind CSS. Template: `create-next-app`.
- Groq (`openai/gpt-oss-120b`, then `qwen/qwen3.8-27b`); Mistral (`mistral-small-latest`, then `open-mistral-nemo`) as the second provider. Rules-only if no key. A provider that answers 401/402/403 is skipped for the life of the instance, so a dead account costs one call, not one call per request. The route answers with the reason and the provider that failed, so the page can say what happened and offer a retry.
- Transcription (`app/api/transcribe/route.ts`, `lib/recorder.ts`, `lib/call.ts`). The browser records the call in 30-second parts and posts each part to the route, which forwards it to Groq's Whisper model and returns text. The transcript is then handled exactly like a pasted request.
- Vitest for tests. Cloudflare Workers (free plan, OpenNext adapter) for hosting; Render as backup.
