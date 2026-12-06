# Architecture and main technical decisions

## Flow

```
pasted request
   |
   v
lib/analyze.ts  (rules, runs in the browser)  -->  items[]  -->  lib/derive.ts  -->  brief, checklist, questions
   |                                                  ^
   +--> POST /api/analyze --> lib/ai.ts --> model --> lib/merge.ts (quote check) --+
```

Every point is an `Item` (`lib/types.ts`): label (confirmed, unclear, missing), category, title, exact quote with start and end offsets, a short reason, a question for the client, and a priority.

## Decisions

**Rules first, model second.** The rule engine is deterministic and instant, and it runs in the browser. The review is complete and valid before any network call. The model pass is an add-on that can fail without breaking the product. This is the main reliability decision: a judge opening the link never waits on a free API tier.

**Evidence is checked in code, not trusted.** The central risk of this product is showing a guess as a fact. So an item with the label confirmed or unclear is only shown if its quote is found in the pasted request (`lib/quote.ts`, ignoring case and spacing, returning the exact original slice). The model cannot confirm wording the rule engine already found vague. "Missing" items describe an absence, so they carry no quote.

**One data model drives everything.** The highlighted original, the three columns, the brief, the checklist and the questions are all derived from the same `items[]`. Removing a point in the review rebuilds the outputs, unless the user has already edited them, in which case the edits are kept and a rebuild button appears.

**Decisions depend on the type of work.** The missing-decision checks are context aware: a mobile app asks for iOS or Android, a logo asks for concepts and file formats, a store asks for payment and shipping, a dashboard asks for data sources. Generic gaps (deadline, budget, definition of done, revisions) apply to all.

**Short question list.** Questions are ordered by priority, a vague word and the matching missing decision are merged into one question, and low priority points are grouped into one line.

**No server storage.** State lives in local storage. The API route is stateless, limits input to 12,000 characters and rate limits per IP so a shared free key is not drained.

**Round 3 direction.** A browser-local brief history (local storage) is the storage foundation for thread intelligence: attributing every statement in a pasted client thread to its message and speaker, and surfacing changes of mind and contradictions across it. History keeps the no-database, nothing-on-the-server rule.

## Services, models and libraries

- Next.js (App Router), React, TypeScript, Tailwind CSS. Template: `create-next-app`.
- Mistral API (`mistral-small-latest`, fallback `open-mistral-nemo`); Groq (`openai/gpt-oss-120b`, `qwen/qwen3.8-27b`) as second provider. Rules-only if no key.
- Vitest for tests. Cloudflare Workers (free plan, OpenNext adapter) for hosting; Render as backup.
