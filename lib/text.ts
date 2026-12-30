// Everything here is ordinary code that reads the client's words. No AI.
import type { Span } from "./schema.ts";

// ---------- Masking ----------
// Replace letters and digits with "#", one for one, so every position stays the same.
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
const PHONE = /(?<![\p{L}\p{N}])\+?\(?\d(?:[ .\-()]{0,2}\d){8,14}(?![\p{L}\p{N}])/gu;
const LOOKS_LIKE_DATE = /\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[.-]\d{1,2}[.-]\d{4}/;
const MONEY_BEFORE = /(?:[$€£₹]|\brs\.?|\binr|\busd|\beur|\bgbp)\s*$/i;

export function mask(message: string): { masked: string; spans: Span[] } {
  const spans: Span[] = [];
  const hide = (s: string) => s.replace(/[\p{L}\p{N}]/gu, (c) => "#".repeat(c.length));
  const masked = message
    .replace(EMAIL, (m, at: number) => (spans.push({ start: at, end: at + m.length }), hide(m)))
    .replace(PHONE, (m, at: number, all: string) => {
      if (LOOKS_LIKE_DATE.test(m) || MONEY_BEFORE.test(all.slice(Math.max(0, at - 6), at))) return m;
      spans.push({ start: at, end: at + m.length });
      return hide(m);
    });
  return { masked, spans };
}

/** Put a masked email or phone number back into AI-written text, only when it is unambiguous. */
export function unmask(text: string, message: string, masked: string, spans: Span[]): string {
  const originals = new Map<string, Set<string>>();
  for (const s of spans) {
    const key = masked.slice(s.start, s.end);
    originals.set(key, (originals.get(key) ?? new Set()).add(message.slice(s.start, s.end)));
  }
  // Longest first, so a short mask never replaces part of a longer one.
  for (const [key, values] of [...originals].sort((a, b) => b[0].length - a[0].length))
    if (values.size === 1) text = text.replaceAll(key, () => [...values][0]);
  return text;
}

// ---------- Finding a quote ----------
/** Collapse whitespace and straighten quote marks, remembering where each character came from. */
function normalise(s: string) {
  let out = "";
  const at: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s[i];
    if (/\s/.test(c)) {
      if (out.endsWith(" ")) continue;
      c = " ";
    } else if ("‘’‚‛`´".includes(c)) c = "'";
    else if ("“”„‟«»".includes(c)) c = '"';
    out += c;
    at.push(i);
  }
  return { out, at };
}
const isWord = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/** Exact position of a quote, allowing only whitespace and quote-mark differences. Never fuzzy. */
export function findQuote(message: string, quote: string): Span | null {
  const m = normalise(message);
  const q = normalise(quote.trim()).out;
  if (!/[\p{L}\p{N}]/u.test(q)) return null;
  for (let i = m.out.indexOf(q); i !== -1; i = m.out.indexOf(q, i + 1)) {
    const end = i + q.length;
    // "one" must not match inside "phone".
    if (isWord(q[0]) && isWord(m.out[i - 1])) continue;
    if (isWord(q[q.length - 1]) && isWord(m.out[end])) continue;
    return { start: m.at[i], end: m.at[end - 1] + 1 };
  }
  return null;
}

export function sentenceAround(message: string, span: Span): Span {
  let start = 0;
  let end = message.length;
  for (const b of message.matchAll(/[.!?]+(?=\s|$)|\n+/g)) {
    const after = b.index + b[0].length;
    if (after <= span.start) start = after;
    else if (after >= span.end) {
      end = after;
      break;
    }
  }
  return { start, end };
}

// ---------- Firmness ----------
const HEDGE =
  /\b(maybe|may be|perhaps|possibly|might|probably|if|unless|ideally|hopefully|optional|optionally|not sure|unsure|not certain|not decided|undecided|haven['’]t decided|thinking (?:of|about)|i guess|i suppose|i think|would be nice|nice to have|or something|tentatively|tbd|tbc|depends|depending)\b/i;
/** The hedge word, if there is one. */
export const findHedge = (s: string): string | null => HEDGE.exec(s)?.[0] ?? null;

const NEGATION = /\b(no|not|never|without|none|nor|cannot|exclude|excluding|skip|avoid|(?:do|does|did|is|are|wo|ca|should|would)n['’]?t)\b/i;
export const isNegated = (s: string) => NEGATION.test(s);

/** Is the quote itself negated, or are the four words before it in the same sentence? */
export function quoteIsNegated(message: string, span: Span): boolean {
  const sentence = sentenceAround(message, span);
  const before = message.slice(sentence.start, span.start).trim().split(/\s+/).slice(-4).join(" ");
  return isNegated(before + " " + message.slice(span.start, span.end));
}

// ---------- Exact dates ----------
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const EXACT_DATE = new RegExp(
  `\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b|\\b${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b|\\b\\d{4}-\\d{1,2}-\\d{1,2}\\b|\\b\\d{1,2}[/.]\\d{1,2}(?:[/.]\\d{2,4})?\\b`,
  "i",
);
/** True only for a written calendar date. We never work one out from words like "next month". */
export const hasExactDate = (s: string) => EXACT_DATE.test(s);

// ---------- Vague words ----------
const LOOK = "What it should look like. Ask for a site they like.";
const EASE = "What the visitor must be able to do, and in how many steps.";
const WHEN = "The actual date.";
const COST = "The amount they can spend.";
const VAGUE: [RegExp, string][] = [
  [/modern|clean|sleek|elegant|beautiful|nice|attractive|stylish|polished|professional|premium|minimal(?:ist|istic)?|good[- ]looking|eye[- ]catching|high[- ]quality|fresh|cool/, LOOK],
  [/simple|simpler|simplest|basic|standard|normal|straightforward/, "What is left out. Simple to use, or small to build?"],
  [/easy|easier|easily|user[- ]friendly|intuitive|seamless|smooth/, EASE],
  [/asap|as soon as possible|soon|quick|quickly|fast|faster|urgent|urgently|immediately|next (?:week|month|year)|end of (?:the )?(?:week|month|year)/, WHEN],
  [/affordable|cheap|cheaper|cheaply|reasonable|budget[- ]friendly|low[- ]cost|low budget|not too expensive|good price/, COST],
  [/etc|and so on|a few|several|some|the usual|things like that/, "Exactly which ones, and how many."],
];
export type VagueWord = Span & { word: string; leavesOpen: string };
export function findVague(message: string): VagueWord[] {
  return VAGUE.flatMap(([words, leavesOpen]) =>
    [...message.matchAll(new RegExp(`\\b(?:${words.source})\\b`, "gi"))].map((m) => ({
      start: m.index, end: m.index + m[0].length, word: m[0], leavesOpen,
    })),
  ).sort((a, b) => a.start - b.start);
}

export const countWords = (s: string) => s.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
