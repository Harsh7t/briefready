// The rule everything follows: AI proposes a label, checks here can only lower it, only a person can raise it.
import type { Area, ChallengeOutput, Draft, Guess, GuessLine, Item, Question, ReadLine } from "./schema.ts";
import { findHedge, findQuote, findVague, hasExactDate, isNegated, mask, quoteIsNegated, sentenceAround, unmask } from "./text.ts";

/** Checked by code on every message, whatever the AI returns. */
export const BASICS = ["pages", "features", "content", "deadline", "finish"] as const satisfies readonly Area[];

/** What we call an undecided area, and the ready-made question for it. */
export const STARTERS: Record<Area, { missing: string; question: string }> = {
  project: { missing: "What is being built", question: "In a sentence or two, what do you want built, and who is it for?" },
  pages: { missing: "Which pages are needed", question: "Which pages do you need? A list of page names is enough." },
  features: { missing: "What visitors can do on it", question: "What should visitors be able to do on the site, for example contact you, book or buy?" },
  content: { missing: "Who provides text and images", question: "Who will supply the text and images, and when will they be ready?" },
  deadline: { missing: "Launch date", question: "What date does this need to be live?" },
  finish: { missing: "What counts as finished", question: "What needs to work before we can call this finished, and how many rounds of changes should I include?" },
  contact: { missing: "Where contact messages go", question: "Where should messages from the site be sent?" },
  budget: { missing: "Budget", question: "What budget do you have in mind for this?" },
  hosting: { missing: "Domain and hosting", question: "Do you already have a domain and hosting, or should I include them?" },
  style: { missing: "Look and feel", question: "Can you send two or three sites whose look you like?" },
  other: { missing: "Other details", question: "Is there anything else I should know before I price this?" },
};

// Question order is a fixed rule: changes what is built, then can delay the launch, then decides when it is done.
export const GROUPS = ["Changes what is built", "Can delay the launch", "Decides when it is done", "Affects your quote"] as const;
const GROUP_OF: Record<Area, number> = {
  project: 0, pages: 0, features: 0, content: 1, deadline: 1, finish: 2, contact: 3, budget: 3, hosting: 3, style: 3, other: 3,
};
export const why = (q: Question) => GROUPS[GROUP_OF[q.area]];
export const MAX_FIRST = 5;

type Candidate = { id: string; line: ReadLine; item: Item };

/** Step 3. Lines whose words are really in the message keep their positions. The rest become guesses. */
export function locate(message: string, read: ReadLine[], guessed: GuessLine[]) {
  const { masked, spans: hidden } = mask(message);
  const plain = (s: string) => unmask(s, message, masked, hidden);
  const candidates: Candidate[] = [];
  const guesses: { id: string; text: string; area: Area }[] = [];
  for (const line of read) {
    const spans = line.quotes.map((q) => findQuote(masked, q)).filter((s) => s !== null);
    if (!spans.length) {
      guesses.push({ id: "", text: plain(line.text), area: line.area });
      continue;
    }
    const id = `L${candidates.length + 1}`;
    const reasons = spans.length < line.quotes.length ? ["Some of the quoted words are not in the message."] : [];
    candidates.push({
      id, line,
      item: { id, area: line.area, kind: line.kind, text: plain(line.text), label: "confirmed", spans, reasons, origin: "message", byUser: false, answer: null, questionId: null },
    });
  }
  guesses.push(...guessed.map((g) => ({ id: "", text: plain(g.text), area: g.area })));
  guesses.forEach((g, i) => (g.id = `G${i + 1}`));
  return { candidates, guesses };
}

/** Check 2: are the words firm? Returns reasons to lower the label. */
export function firmness(message: string, item: Pick<Item, "spans" | "text" | "kind" | "area">): string[] {
  const reasons: string[] = [];
  const quote = item.spans.map((s) => message.slice(s.start, s.end)).join(" … ");
  const around = item.spans.map((s) => sentenceAround(message, s)).map((s) => message.slice(s.start, s.end));

  const hedge = around.map(findHedge).find(Boolean);
  if (hedge) reasons.push(`The client said “${hedge}”.`);

  // "Can we also have a login?" is a wish to discuss, not a decision.
  if (around.some((s) => s.trimEnd().endsWith("?"))) reasons.push("The client asked this as a question.");

  // A "no" must stay an exclusion, and an exclusion needs a "no".
  const wordsSayNo = item.spans.some((s) => quoteIsNegated(message, s));
  if (wordsSayNo !== (item.kind === "exclude" || isNegated(item.text)))
    reasons.push(wordsSayNo ? "The client’s words say “no” here." : "The client’s words do not rule this out.");

  // Style words get their own line, so "modern website for my bakery" still proves "Website for a bakery".
  const vagueQuote = findVague(quote);
  const vagueText = findVague(item.text);
  if (item.area === "deadline" && !hasExactDate(quote)) reasons.push("No exact date was given.");
  else if (item.area === "budget" && !/\d/.test(quote)) reasons.push("No amount was given.");
  else if (vagueQuote.length && (vagueText.length || ["style", "budget", "deadline"].includes(item.area)))
    reasons.push(`“${vagueQuote[0].word}” can mean different things.`);
  return reasons;
}

const stems = (s: string) =>
  new Set((s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter((w) => !/^(the|and|for|with|from|our|your|will|client|site|website|page|pages|that|this|them|their)$/.test(w)).map((w) => w.slice(0, 5)));
/** A link the AI returned is believed only if the guess and the client line share a real word. */
function sharesWord(guess: string, item: Item, message: string) {
  const said = stems(item.text + " " + item.spans.map((s) => message.slice(s.start, s.end)).join(" "));
  const g = stems(guess);
  // "Website for a bakery" has only common words left once they are removed, so an exact match also counts.
  return [...g].some((w) => said.has(w)) || guess.trim().toLowerCase() === item.text.trim().toLowerCase();
}

/** Steps 4 (its answers) and 5. `challenge` is null when that call failed: then nothing is confirmed. */
export function assemble(
  message: string,
  located: ReturnType<typeof locate>,
  challenge: ChallengeOutput | null,
  mode: Draft["mode"] = "ai",
  notices: string[] = [],
): Draft {
  const { masked, spans: hidden } = mask(message);
  const plain = (s: string) => unmask(s, message, masked, hidden);
  const items: Item[] = located.candidates.map((c) => ({ ...c.item, reasons: [...c.item.reasons] }));

  // Checks 2 and 3. A line the Challenge step did not mention counts as not checked.
  for (const item of items) {
    item.reasons.push(...firmness(message, item));
    const verdicts = challenge?.verdicts.filter((v) => v.lineId === item.id) ?? [];
    if (!verdicts.length) item.reasons.push("Not checked.");
    else if (verdicts.some((v) => !v.proves)) item.reasons.push(plain(verdicts.find((v) => !v.proves)!.reason) || "The words do not prove this on their own.");
  }

  // Check 4. Both sides of a conflict are lowered. Two sides of the same decision become one line with both quotes.
  const mergedInto = new Map<string, string>();
  const live = (id: string) => {
    while (mergedInto.has(id)) id = mergedInto.get(id)!;
    return items.find((i) => i.id === id);
  };
  for (const c of challenge?.conflicts ?? []) {
    const sides = [...new Set(c.lineIds.map(live).filter((i) => i !== undefined))];
    if (sides.length < 2) continue;
    const said = sides.map((s) => `“${message.slice(s.spans[0].start, s.spans[0].end)}”`).join(" and ");
    if (sides.every((s) => s.area === sides[0].area)) {
      const [first, ...rest] = sides;
      first.text = plain(c.title);
      first.kind = "include";
      first.spans = sides.flatMap((s) => s.spans).sort((a, b) => a.start - b.start);
      first.reasons = [`These do not fit together: ${said}.`];
      for (const r of rest) {
        mergedInto.set(r.id, first.id);
        items.splice(items.indexOf(r), 1);
      }
    } else for (const s of sides) s.reasons.push(`These do not fit together: ${said}.`);
  }
  for (const item of items) if (item.reasons.length) item.label = "unclear";

  // Subtract. A guess goes only when a Confirmed line covers it. Any doubt means it is held back.
  const covers = new Map<string, Set<string | null>>();
  for (const c of challenge?.covers ?? []) covers.set(c.guessId, (covers.get(c.guessId) ?? new Set()).add(c.lineId));
  const held = located.guesses.filter((g) => {
    const links = [...(covers.get(g.id) ?? [])];
    const line = links.length === 1 && links[0] ? live(links[0]) : undefined;
    return !(line?.label === "confirmed" && sharesWord(g.text, line, message));
  });

  // Missing decisions, from the Challenge step and then the five basics.
  const missing = new Map<string, Item>();
  const newMissing = (area: Area, text = STARTERS[area].missing): Item => {
    const item: Item = { id: `M${missing.size + 1}`, area, kind: "include", text, label: "missing", spans: [], reasons: [], origin: "message", byUser: false, answer: null, questionId: null };
    missing.set(item.id, item);
    return item;
  };
  const missingId = new Map<string, Item>();
  for (const m of challenge?.missing ?? []) if (!missingId.has(m.id)) missingId.set(m.id, newMissing(m.area, plain(m.text)));
  for (const area of BASICS) if (![...items, ...missing.values()].some((i) => i.area === area)) newMissing(area);

  // Questions. Each open line and each held-back guess ends up in exactly one.
  const questions: Question[] = [];
  const guesses: Guess[] = held.map((g) => ({ ...g, questionId: "" }));
  const open = () => [...items, ...missing.values()].filter((i) => i.label !== "confirmed");
  const addQuestion = (area: Area, text = STARTERS[area].question) => {
    const q: Question = { id: `Q${questions.length + 1}`, text, area, withQuote: false, removed: false };
    questions.push(q);
    return q;
  };
  for (const d of challenge?.questions ?? []) {
    const lines = [...d.lineIds.map(live), ...d.missingIds.map((id) => missingId.get(id))].filter((i) => i && i.label !== "confirmed" && !i.questionId) as Item[];
    const its = guesses.filter((g) => d.guessIds.includes(g.id) && !g.questionId);
    if (!lines.length && !its.length) continue;
    const q = addQuestion(d.area, plain(d.text));
    for (const x of [...lines, ...its]) x.questionId = q.id;
  }
  // Never ask "Which pages do you need?" when the client has said. Guesses left over in a settled area are checked together.
  const settled = (area: Area) => area === "other" || items.some((i) => i.area === area && i.label === "confirmed");
  for (const x of open()) if (!x.questionId) x.questionId = (questions.find((q) => q.area === x.area) ?? addQuestion(x.area)).id;
  const loose: Guess[] = [];
  for (const g of guesses) {
    if (g.questionId) continue;
    const q = questions.find((q) => q.area === g.area);
    if (!q && settled(g.area)) loose.push(g);
    else g.questionId = (q ?? addQuestion(g.area)).id;
  }
  if (loose.length) {
    const q = addQuestion("finish", `Is this what you expect, or should anything change? ${loose.map((g) => g.text).join("; ")}.`);
    newMissing("finish", "Smaller details to agree").questionId = q.id;
    for (const g of loose) g.questionId = q.id;
  }
  // A question must have a line to settle, or answering it would change nothing.
  for (const q of questions) if (!open().some((i) => i.questionId === q.id)) newMissing(q.area, settled(q.area) ? `Not agreed: ${guesses.find((g) => g.questionId === q.id)!.text}` : undefined).questionId = q.id;

  const all = [...items, ...missing.values()];
  const position = (q: Question) => Math.min(...all.filter((i) => i.questionId === q.id).map((i) => i.spans[0]?.start ?? Infinity));
  const size = (q: Question) => [...all, ...guesses].filter((x) => x.questionId === q.id).length;
  questions.sort((a, b) => GROUP_OF[a.area] - GROUP_OF[b.area] || size(b) - size(a) || (position(a) < position(b) ? -1 : position(a) > position(b) ? 1 : 0));
  let first = 0;
  for (const q of questions) q.withQuote = GROUP_OF[q.area] === 3 || ++first > MAX_FIRST;
  questions.sort((a, b) => Number(a.withQuote) - Number(b.withQuote));

  return { message, mode, notices, items: all, guesses, questions };
}

/** No AI at all: the five basics as missing, with ready-made questions. */
export const blankDraft = (message: string, mode: "short" | "manual", notices: string[] = []) =>
  assemble(message, { candidates: [], guesses: [] }, null, mode, notices);
