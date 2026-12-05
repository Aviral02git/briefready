import { analyze } from "../lib/analyze";
import { deriveOutputs, fullMarkdown } from "../lib/derive";
import { EXAMPLES } from "../lib/examples";
const ex = EXAMPLES.find((e) => e.id === (process.argv[2] ?? "chat"))!;
console.log(fullMarkdown(deriveOutputs(ex.text, analyze(ex.text))));
