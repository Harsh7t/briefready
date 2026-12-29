// npm run score -- tuning
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { readCsv } from "./csv.ts";

type Row = Record<string, string>;
type Tally = { yes: number; no: number; blank: number };

export function score(found: Row[], confirmed: Row[], key: Record<string, { A: string; B: string }>) {
  const table = new Map<string, Tally>();
  const add = (name: string, answer: string) => {
    const t = table.get(name) ?? { yes: 0, no: 0, blank: 0 };
    t[/^y/i.test(answer) ? "yes" : /^n/i.test(answer) ? "no" : "blank"]++;
    table.set(name, t);
  };
  for (const r of found) for (const s of ["A", "B"] as const) add(`${key[r.message_id][s]}: ${r.kind} found`, r[`in_${s}`]);
  for (const r of confirmed) add(`${key[r.message_id][r.system as "A" | "B"]}: confirmed lines proved`, r.proved);
  return table;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = `${import.meta.dirname}/${process.argv[2]}/results`;
  const table = score(readCsv(`${out}/judge_found.csv`), readCsv(`${out}/judge_confirmed.csv`), JSON.parse(readFileSync(`${out}/key.json`, "utf8")));
  for (const [name, { yes, no, blank }] of [...table].sort()) {
    const n = yes + no;
    console.log(`${name}: ${yes} of ${n}${n ? ` (${Math.round((100 * yes) / n)}%)` : ""}${blank ? `, ${blank} not judged` : ""}`);
  }
}
