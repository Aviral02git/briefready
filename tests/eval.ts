import { analyze } from "../lib/analyze";
import { deriveOutputs } from "../lib/derive";
import { isVerifiedQuote } from "../lib/quote";
import { EXAMPLES } from "../lib/examples";
console.log("| Request | Confirmed | Unclear | Missing | Questions | Quotes verified |");
console.log("|---|---|---|---|---|---|");
for (const ex of EXAMPLES) {
  const items = analyze(ex.text);
  const q = deriveOutputs(ex.text, items).questions.length;
  const quoted = items.filter((i) => i.label !== "missing");
  const ok = quoted.filter((i) => isVerifiedQuote(ex.text, i.quote)).length;
  const c = (l: string) => items.filter((i) => i.label === l).length;
  console.log(`| ${ex.title} | ${c("confirmed")} | ${c("unclear")} | ${c("missing")} | ${q} | ${ok}/${quoted.length} |`);
}
