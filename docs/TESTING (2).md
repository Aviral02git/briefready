# Testing

`npm test` runs 177 automated tests (`tests/analyze.test.ts`, `tests/score.test.ts`, `tests/adversarial.test.ts`, `tests/extract.test.ts`, `tests/merge.test.ts`, `tests/thread.test.ts`, `tests/answers.test.ts`, `tests/diff.test.ts`, `tests/history.test.ts`, `tests/ai.test.ts`, `tests/call.test.ts`):

- the example from the problem statement ("Build a modern website quickly") gives the expected result
- details stated in a request (budget, date, count, technology, who does what) are confirmed, and are not reported as missing
- vague wording is never confirmed ("should look modern", urgency words are not a deadline)
- model output is verified: invented or missing quotes are dropped, absent-decision items need a question, vague wording cannot be confirmed
- for every example request, every confirmed and unclear point quotes the original exactly
- 300 random requests never throw and keep every quote verifiable; empty, whitespace and very long input are handled
- readiness is the share of points that need no follow-up; decision areas are settled only when every point in them is confirmed
- emails, phone numbers and links shared in the request are confirmed with quotes; budgets and dates are never read as phone numbers
- quotes still verify when the model substitutes curly quotes, em dashes or ellipses; the returned quote is always the original slice
- references to outside context ("as discussed", "same as last time") are flagged unclear; comparisons without a baseline ("faster than it is now") are too
- a redesign request with no link raises "Current version not shared"; a request with no exclusions raises "No exclusions stated"
- 45+ behavioural tests include a Hinglish suite (urgency, price feelings, quality words, open-ended lists, relative timing, budget ranges, "ek app")
- 13 hostile inputs (emoji, HTML injection, markdown, all-caps, Hinglish, blank, digit soup, repeated text, code paste) never throw, keep every quote verifiable and still derive outputs

## Round 3 tests

- **Thread intelligence** (`tests/thread.test.ts`): a WhatsApp export, `Name:` lines and email `From:/Subject:` blocks each split into the right messages with the right speakers; body offsets are exact; header lines are blanked out of the analysed text without moving an offset; a WhatsApp timestamp is not read as the deadline; a plain request stays a single message; a paragraph-only thread falls back to parts with a note; every quoted point is attributed to the message that stated it.
- **Changes of mind**: a budget restated later is reported with both quotes and both speakers (and both message numbers); a thread that agrees with itself reports nothing; a feature asked for and later ruled out is reported as ruled out; the earlier point is reopened with a question and readiness drops instead of double counting; email threads attribute to the right person.
- **Answer link** (`tests/answers.test.ts`): the questions survive the link fragment and back; the link stays short; only open points travel, most important first; a code pasted with a link or stray whitespace still decodes; an answered point becomes Confirmed with the client's words and keeps its place; readiness rises; other decisions in the answer are confirmed too; "not sure" stays open and does not move readiness; an answer for a point that no longer exists is skipped.
- **Re-review diff** (`tests/diff.test.ts`): kept, changed, new and closed points are classified; a settled point is carried over with fresh offsets; only the changed decision is reopened and both values are shown; a still-open point is not duplicated; readiness does not fall when nothing changed.
- **Brief history** (`tests/history.test.ts`, `tests/ai.test.ts`, `tests/call.test.ts`): save, list newest first, delete, update in place, cap at 20 entries, survive a corrupt save, name a request from its first real line.

## Model pass (`tests/ai.test.ts`, `tests/call.test.ts`)

- A model absence in a decision area that is only partly settled is kept; one the rules already raised in that area, or one that restates a point already on the review, is dropped.
- A confirmed point the rules never quoted is kept; an invented quote is still dropped.
- The provider that answers supplies the points; a provider that answers 402 is skipped after one call and later requests go straight to the next provider; with every provider down the review stays rules-only; a non-JSON answer is reported as `bad-json`.

## Example requests (`npx tsx tests/eval.ts`)

| Request | Confirmed | Unclear | Missing | Questions | Quotes verified |
|---|---|---|---|---|---|
| Modern website, quickly | 1 | 2 | 11 | 9 | 3/3 |
| Bakery online store | 11 | 5 | 5 | 7 | 16/16 |
| Fitness app, ASAP | 6 | 5 | 8 | 9 | 11/11 |
| Logo for a cafe | 4 | 1 | 5 | 4 | 5/5 |
| Sales dashboard | 4 | 1 | 8 | 6 | 5/5 |
| Casual chat message | 4 | 2 | 9 | 7 | 6/6 |

## User testing

Real feedback from people who handle client requests will be added here as it comes in.
