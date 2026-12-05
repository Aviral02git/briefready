# Testing

`npm test` runs 45 automated tests (`tests/analyze.test.ts`, `tests/score.test.ts`):

- the example from the problem statement ("Build a modern website quickly") gives the expected result
- details stated in a request (budget, date, count, technology, who does what) are confirmed, and are not reported as missing
- vague wording is never confirmed ("should look modern", urgency words are not a deadline)
- model output is verified: invented or missing quotes are dropped, absent-decision items need a question, vague wording cannot be confirmed
- for every example request, every confirmed and unclear point quotes the original exactly
- 300 random requests never throw and keep every quote verifiable; empty, whitespace and very long input are handled
- readiness is the share of points that need no follow-up; decision areas are settled only when every point in them is confirmed
- emails, phone numbers and links shared in the request are confirmed with quotes; budgets and dates are never read as phone numbers

## Example requests (`npx tsx tests/eval.ts`)

| Request | Confirmed | Unclear | Missing | Questions | Quotes verified |
|---|---|---|---|---|---|
| Modern website, quickly | 1 | 2 | 10 | 9 | 3/3 |
| Bakery online store | 11 | 5 | 4 | 7 | 16/16 |
| Fitness app, ASAP | 6 | 5 | 7 | 9 | 11/11 |
| Logo for a cafe | 4 | 1 | 4 | 4 | 5/5 |
| Sales dashboard | 4 | 1 | 7 | 6 | 5/5 |
| Casual chat message | 4 | 2 | 8 | 7 | 6/6 |

## User testing

Real feedback from people who handle client requests will be added here as it comes in.
