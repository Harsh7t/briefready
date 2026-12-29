// npm run eval -- tuning
import { mkdirSync, writeFileSync } from "node:fs";
import { heldBack, words } from "../lib/draft.ts";
import { generate, MODEL } from "../lib/gemini.ts";
import { check } from "../lib/pipeline.ts";
import { mask } from "../lib/text.ts";
import { baseline } from "./baseline.ts";
import { readCsv, writeCsv } from "./csv.ts";

const set = process.argv[2];
if (set !== "tuning" && set !== "unseen") throw new Error("Say which set: tuning or unseen");
const dir = `${import.meta.dirname}/${set}`;
const out = `${dir}/results`;
const messages = readCsv(`${dir}/messages.csv`);
const gold = readCsv(`${dir}/marks.csv`).filter((m) => m.marker.toLowerCase() === "agreed");
if (!messages.length) throw new Error(`${dir}/messages.csv is empty`);
mkdirSync(out, { recursive: true });

type System = { stated: string[]; open: string[]; confirmed: { line: string; quote: string }[] };
const key: Record<string, { A: string; B: string }> = {};
const found: Record<string, string>[] = [];
const confirmed: Record<string, string>[] = [];
const failures: string[] = [];
const seconds: number[] = [];

async function one({ message_id: id, message }: Record<string, string>) {
  const started = Date.now();
  const draft = await check(message, generate);
  seconds.push((Date.now() - started) / 1000);
  const base = await baseline(mask(message).masked, generate);
  writeFileSync(`${out}/${id}.json`, JSON.stringify({ model: MODEL, draft, base }, null, 2));

  const quote = (i: (typeof draft.items)[number]) => words(draft, i).join(" … ");
  const line = (i: (typeof draft.items)[number]) => (i.kind === "exclude" ? "Not included: " : "") + i.text;
  const said = draft.items.filter((i) => i.label !== "missing");
  const systems: Record<string, System> = {
    briefready: {
      stated: said.map((i) => `${line(i)} [${quote(i)}]`),
      // The brief promises that guesses only count through the question they feed.
      open: [...draft.items.filter((i) => i.label !== "confirmed").map(line), ...heldBack(draft).map((g) => `Assumed: ${g.text}`), ...draft.questions.map((q) => q.text)],
      confirmed: said.filter((i) => i.label === "confirmed").map((i) => ({ line: line(i), quote: quote(i) })),
    },
    baseline: {
      stated: [...base.confirmed, ...base.unclear].map((c) => `${c.text} [${c.quote}]`),
      open: [...base.unclear.map((u) => u.text), ...base.missing, ...base.questions],
      confirmed: base.confirmed.map((c) => ({ line: c.text, quote: c.quote })),
    },
  };
  const k = (key[id] = Math.random() < 0.5 ? { A: "briefready", B: "baseline" } : { A: "baseline", B: "briefready" });
  for (const g of gold.filter((m) => m.message_id === id)) {
    const list = g.kind === "stated" ? "stated" : "open";
    found.push({ message_id: id, kind: g.kind, item: g.item, list_A: systems[k.A][list].join("\n"), list_B: systems[k.B][list].join("\n"), in_A: "", in_B: "" });
  }
  for (const s of ["A", "B"] as const) for (const c of systems[k[s]].confirmed) confirmed.push({ message_id: id, system: s, message, line: c.line, quote: c.quote, proved: "" });
}

// Four at a time, to stay inside the API's rate limit.
const queue = [...messages];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let m = queue.shift(); m; m = queue.shift()) {
    const id = m.message_id;
    await one(m).catch((e) => failures.push(`${id}: ${e instanceof Error ? e.name : "error"}`));
  }
}));

const order = (a: Record<string, string>, b: Record<string, string>) => a.message_id.localeCompare(b.message_id, "en", { numeric: true });
writeCsv(`${out}/judge_found.csv`, found.sort(order), ["message_id", "kind", "item", "list_A", "list_B", "in_A", "in_B"]);
writeCsv(`${out}/judge_confirmed.csv`, confirmed.sort(order), ["message_id", "system", "message", "line", "quote", "proved"]);
writeFileSync(`${out}/key.json`, JSON.stringify(key, null, 2));
seconds.sort((a, b) => a - b);
console.log(`${messages.length - failures.length} of ${messages.length} messages ran with ${MODEL}. Median check: ${seconds[Math.floor(seconds.length / 2)]?.toFixed(1)} s, slowest ${seconds.at(-1)?.toFixed(1)} s.`);
if (failures.length) console.log("Failed:\n" + failures.join("\n"));
if (!gold.length) console.log("No rows with marker \"agreed\" in marks.csv, so judge_found.csv is empty.");
