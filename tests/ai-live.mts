import { analyze } from "../lib/analyze";
import { aiReview } from "../lib/ai";
const text = process.argv[2] ?? "Build a modern website quickly for my dental clinic. I will send the logo. Make it feel trustworthy.";
const base = analyze(text);
const t0 = Date.now();
const r = await aiReview(text, base);
console.log({ ok: r.ok, reason: r.reason, dropped: r.dropped, ms: Date.now() - t0 });
for (const i of r.items) console.log(i.label.padEnd(9), i.category.padEnd(12), i.title, "|", i.quote ?? "-");
