import { analyze } from "../lib/analyze";
const t = process.argv[2] ?? "Build a modern website quickly";
for (const i of analyze(t)) console.log(i.label.padEnd(9), i.category.padEnd(14), i.title, "|", i.quote ?? "-");
