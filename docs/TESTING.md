# Testing

`npm test` runs 113 automated tests (`tests/analyze.test.ts`, `tests/score.test.ts`, `tests/adversarial.test.ts`):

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
