// What a person can do to a draft. Pure functions: each returns a new draft.
import type { Area, Draft, Item, Question } from "./schema.ts";
import { MAX_FIRST, STARTERS } from "./label.ts";
import { findQuote } from "./text.ts";

export const isOpen = (i: Item) => i.label !== "confirmed";
export const openItems = (d: Draft, q: Question) => d.items.filter((i) => i.questionId === q.id && isOpen(i));
/** A guess is held back while its question still has something open. Settle the question and it is discarded. */
export const heldBack = (d: Draft) => d.guesses.filter((g) => d.items.some((i) => i.questionId === g.questionId && isOpen(i)));
export const settles = (d: Draft, q: Question) => openItems(d, q).length + heldBack(d).filter((g) => g.questionId === q.id).length;
export const openQuestions = (d: Draft) => d.questions.filter((q) => !q.removed && openItems(d, q).length > 0);
export const counts = (d: Draft) => ({
  confirmed: d.items.filter((i) => i.label === "confirmed").length,
  unclear: d.items.filter((i) => i.label === "unclear").length,
  missing: d.items.filter((i) => i.label === "missing").length,
  heldBack: heldBack(d).length,
});

/** Any line that is open needs a question. */
function withQuestion(d: Draft, item: Item): Draft {
  let questions = d.questions;
  let q = questions.find((x) => x.id === item.questionId) ?? questions.find((x) => x.area === item.area && !x.removed && openItems(d, x).length > 0);
  if (!q) {
    q = { id: `Q${Math.max(0, ...questions.map((x) => Number(x.id.slice(1)))) + 1}`, text: STARTERS[item.area].question, area: item.area, withQuote: openQuestions(d).filter((x) => !x.withQuote).length >= MAX_FIRST, removed: false };
    questions = [...questions, q];
  }
  const linked = { ...item, questionId: q.id };
  const exists = d.items.some((i) => i.id === item.id);
  return { ...d, questions, items: exists ? d.items.map((i) => (i.id === item.id ? linked : i)) : [...d.items, linked] };
}
const get = (d: Draft, id: string) => d.items.find((i) => i.id === id)!;

/** Rewording a line drops it to Unclear until it is confirmed again with the client's words. */
export function editItem(d: Draft, id: string, text: string): Draft {
  const item = get(d, id);
  text = text.trim();
  if (!text || text === item.text) return d;
  return withQuestion(d, { ...item, text, label: "unclear", origin: "edit", byUser: true, reasons: ["You changed the wording."] });
}
export const markUnclear = (d: Draft, id: string): Draft =>
  withQuestion(d, { ...get(d, id), label: "unclear", byUser: true, reasons: ["You marked this as unclear."] });

/** A line can be confirmed only against the client's words: a quote in the message or a recorded reply. */
export const canConfirm = (i: Item) => isOpen(i) && (i.spans.length > 0 || i.answer !== null);
export function confirmItem(d: Draft, id: string): Draft {
  const item = get(d, id);
  if (!canConfirm(item)) return d;
  return { ...d, items: d.items.map((i) => (i.id === id ? { ...i, label: "confirmed", byUser: true, reasons: [] } : i)) };
}

/** Record the client's reply against one open line, in the user's wording of what was agreed. */
export function settleItem(d: Draft, id: string, text: string, reply: string, date: string, kind: Item["kind"] = "include"): Draft {
  text = text.trim();
  reply = reply.trim();
  if (!text || !reply || !date) return d;
  return { ...d, items: d.items.map((i) => (i.id === id ? { ...i, text, kind, label: "confirmed", origin: "reply", byUser: true, reasons: [], answer: { text: reply, date } } : i)) };
}

/** Add a line the checks missed. It needs the client's exact words, and starts Unclear like any other edit. */
export function addItem(d: Draft, area: Area, text: string, words: string): Draft | null {
  const span = findQuote(d.message, words);
  if (!span || !text.trim()) return null;
  const n = Math.max(0, ...d.items.filter((i) => i.id[0] === "U").map((i) => Number(i.id.slice(1)))) + 1;
  // A blank "missing" entry for this area is now answered by the message itself.
  const items = d.items.filter((i) => !(i.label === "missing" && i.area === area && i.text === STARTERS[area].missing));
  return withQuestion({ ...d, items }, { id: `U${n}`, area, kind: "include", text: text.trim(), label: "unclear", spans: [span], reasons: ["You added this line."], origin: "edit", byUser: true, answer: null, questionId: null });
}

export const updateQuestion = (d: Draft, id: string, change: Partial<Pick<Question, "text" | "removed">>): Draft => ({
  ...d, questions: d.questions.map((q) => (q.id === id ? { ...q, ...change } : q)),
});
export function moveQuestion(d: Draft, id: string, by: -1 | 1): Draft {
  const q = d.questions.find((x) => x.id === id)!;
  const shown = openQuestions(d).filter((x) => x.withQuote === q.withQuote);
  const other = shown[shown.indexOf(q) + by];
  if (!other) return d;
  return { ...d, questions: d.questions.map((x) => (x === q ? other : x === other ? q : x)) };
}

// ---------- Brief ----------
export const ROWS: [Area, string][] = [
  ["project", "Project"], ["pages", "Pages"], ["features", "Features"], ["content", "Content"], ["deadline", "Launch"],
  ["budget", "Budget"], ["style", "Style"], ["contact", "Contact inbox"], ["hosting", "Domain and hosting"], ["finish", "Finish"], ["other", "Other"],
];
/** "Budget: Budget" says nothing twice, so the brief leaves the repeat out. */
export const addsDetail = (rowName: string, i: Item) => ![rowName, `${rowName} date`].some((n) => n.toLowerCase() === i.text.toLowerCase());
export type Row = { name: string; confirmed: Item[]; open: Item[] };
export function briefRows(d: Draft): Row[] {
  const row = (name: string, items: Item[]): Row => ({ name, confirmed: items.filter((i) => !isOpen(i)), open: items.filter(isOpen) });
  const rows = ROWS.map(([area, name]) => row(name, d.items.filter((i) => i.area === area && !(i.kind === "exclude" && !isOpen(i)))));
  const excluded = d.items.filter((i) => i.kind === "exclude" && !isOpen(i));
  if (excluded.length) rows.splice(3, 0, row("Not included", excluded));
  return rows.filter((r) => r.name !== "Other" || r.confirmed.length || r.open.length);
}
/** Confirmed lines only, and only things we deliver. */
export const checklist = (d: Draft) => d.items.filter((i) => !isOpen(i) && i.kind === "include" && ["project", "pages", "features"].includes(i.area));

export const words = (d: Draft, i: Item) => i.spans.map((s) => d.message.slice(s.start, s.end));
const TBC = "To be confirmed";

export function briefText(d: Draft, notes = ""): string {
  const lines = ["PROJECT BRIEF", ""];
  for (const r of briefRows(d)) {
    lines.push(`${r.name}:`);
    for (const i of r.confirmed) lines.push(`- ${i.text}`);
    for (const i of r.open) lines.push(`- ${addsDetail(r.name, i) ? `${i.text}: ` : ""}${TBC}${i.spans.length ? ` (client said ${words(d, i).map((w) => `“${w}”`).join(", ")})` : ""}`);
    if (!r.confirmed.length && !r.open.length) lines.push(`- ${TBC}`);
    lines.push("");
  }
  const list = checklist(d);
  lines.push("DELIVERABLES CHECKLIST (confirmed only)", "");
  lines.push(...(list.length ? list.map((i) => `[ ] ${i.text}`) : ["Nothing is confirmed yet."]));
  if (notes.trim()) lines.push("", "NOTES", "", notes.trim());
  return lines.join("\n");
}
export const questionsText = (greeting: string, qs: Question[]) => [greeting.trim(), qs.map((q, i) => `${i + 1}. ${q.text}`).join("\n\n")].filter(Boolean).join("\n\n");
