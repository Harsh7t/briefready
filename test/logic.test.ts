import { describe, expect, it } from "vitest";
import { BAKERY } from "../lib/example.ts";
import { assemble, blankDraft, firmness, locate, why } from "../lib/label.ts";
import { addItem, briefRows, briefText, canConfirm, checklist, confirmItem, counts, editItem, heldBack, markUnclear, moveQuestion, openQuestions, settleItem, settles } from "../lib/draft.ts";
import type { ReadLine } from "../lib/schema.ts";
import { findHedge, findQuote, findVague, hasExactDate, mask, quoteIsNegated, unmask } from "../lib/text.ts";
import { challenge, guesses, read } from "./fixtures/bakery.ts";

const at = (m: string, q: string) => { const s = findQuote(m, q); return s && m.slice(s.start, s.end); };
const build = () => assemble(BAKERY, locate(BAKERY, read, guesses), challenge);
const line = (over: Partial<ReadLine>): ReadLine => ({ text: "Blog", quotes: ["a blog"], area: "features", kind: "include", ...over });
const yes = (n: number) => Array.from({ length: n }, (_, i) => ({ lineId: `L${i + 1}`, proves: true, reason: "" }));
const ok = { verdicts: yes(9), conflicts: [], covers: [], missing: [], questions: [] };

describe("finding a quote", () => {
  it("allows whitespace and quote-mark differences only", () => {
    expect(at("I’ll  send\nthe photos.", "I'll send the photos")).toBe("I’ll  send\nthe photos");
    expect(at("send the photos", "send the photo's")).toBeNull();
    expect(at("send the photos", "Send the photos")).toBeNull();
    expect(at("send the photos", "send photos")).toBeNull();
    expect(at("anything", "  ")).toBeNull();
    expect(at("anything.", ".")).toBeNull();
  });
  it("does not match inside another word", () => {
    expect(findQuote("a phone and one page", "one")).toEqual({ start: 12, end: 15 });
    expect(findQuote("a phone", "one")).toBeNull();
  });
});

describe("masking", () => {
  it("keeps every position the same", () => {
    const m = "Mail me@shop.co.uk or +91 98765 43210 😀 about the menu";
    const { masked } = mask(m);
    expect(masked).toHaveLength(m.length);
    expect(masked).toBe("Mail ##@####.##.## or +## ##### ##### 😀 about the menu");
    expect(findQuote(masked, "the menu")).toEqual({ start: m.indexOf("the menu"), end: m.length });
  });
  it("leaves dates, prices and short numbers alone", () => {
    for (const m of ["by 2026-12-28 please", "₹20000 - 30000", "Rs. 10000-15000 total", "5 pages, 12 photos", "call 28.12.2026"]) expect(mask(m).masked).toBe(m);
  });
  it("restores a masked value only when it is certain", () => {
    const m = "ann@shop.com";
    const a = mask(m);
    expect(unmask("Send to ###@####.###", m, a.masked, a.spans)).toBe("Send to ann@shop.com");
    const two = "ann@shop.com bob@shop.com";
    const b = mask(two);
    expect(unmask("Send to ###@####.###", two, b.masked, b.spans)).toBe("Send to ###@####.###");
  });
});

describe("firm words", () => {
  const reasons = (message: string, l: Partial<ReadLine>) => firmness(message, locate(message, [line(l)], []).candidates[0].item);
  it("lowers hedged lines in the same sentence only", () => {
    expect(reasons("Add a blog, maybe.", {})).toHaveLength(1);
    expect(reasons("If the budget allows, add a blog.", {})).toHaveLength(1);
    expect(reasons("Add a blog. Maybe a shop later.", {})).toHaveLength(0);
    expect(findHedge("The gift shop")).toBeNull();
  });
  it("keeps a no as an exclusion", () => {
    expect(reasons("I do not want a blog.", {})).toHaveLength(1);
    expect(reasons("I do not want a blog.", { kind: "exclude" })).toHaveLength(0);
    expect(reasons("I want a blog.", { kind: "exclude" })).toHaveLength(1);
    expect(reasons("We don’t have a logo.", { text: "Client has no logo", quotes: ["don't have a logo"] })).toHaveLength(0);
    expect(quoteIsNegated("No shop. I want a blog.", findQuote("No shop. I want a blog.", "a blog")!)).toBe(false);
  });
  it("never confirms a question, or a budget without an amount", () => {
    expect(reasons("Can we have a blog?", {})).toEqual(["The client asked this as a question."]);
    expect(reasons("Any ideas? I want a blog.", {})).toHaveLength(0);
    expect(reasons("Keep the cost low.", { text: "Low cost", quotes: ["the cost low"], area: "budget" })).toEqual(["No amount was given."]);
    expect(reasons("The budget is 40,000 rupees.", { text: "Budget of 40,000 rupees", quotes: ["40,000 rupees"], area: "budget" })).toHaveLength(0);
    expect(reasons("Like the big ones but simpler.", { text: "Simpler", quotes: ["simpler"], area: "style" })).toHaveLength(1);
  });
  it("never accepts a relative date", () => {
    expect(hasExactDate("next month")).toBe(false);
    expect(hasExactDate("in 2 weeks")).toBe(false);
    for (const d of ["15 March", "March 15th", "2027-01-05", "5/1/2027"]) expect(hasExactDate(d)).toBe(true);
    expect(reasons("Live by next month.", { area: "deadline", text: "Launch", quotes: ["next month"] })).toEqual(["No exact date was given."]);
    expect(reasons("Live by 15 March.", { area: "deadline", text: "Live by 15 March", quotes: ["by 15 March"] })).toEqual([]);
  });
  it("gives style words their own line", () => {
    const m = "I need a modern website for my bakery.";
    expect(reasons(m, { text: "Website for a bakery", quotes: ["modern website for my bakery"], area: "project" })).toEqual([]);
    expect(reasons(m, { text: "Modern look", quotes: ["modern"], area: "style" })).toHaveLength(1);
  });
  it("flags vague words with what they leave open", () => {
    expect(findVague("Simple, ASAP. Mostly cleaner.").map((v) => v.word)).toEqual(["Simple", "ASAP"]);
  });
});

describe("the bakery example, with fixed AI output", () => {
  it("gives 6, 5, 4 and 8, then 8, 3, 4 and 6 after the reply", () => {
    let d = build();
    expect(counts(d)).toEqual({ confirmed: 6, unclear: 5, missing: 4, heldBack: 8 });
    const reply = "One page is fine, put our story on it. For orders just a WhatsApp button is enough.";
    d = settleItem(d, d.items.find((i) => i.text === "One page or several")!.id, "One page, with the family story on it", reply, "2027-01-12");
    d = settleItem(d, d.items.find((i) => i.text === "How ordering works")!.id, "WhatsApp order button", reply, "2027-01-12");
    expect(counts(d)).toEqual({ confirmed: 8, unclear: 3, missing: 4, heldBack: 6 });
    expect(heldBack(d).map((g) => g.text)).not.toContain("Five separate pages");
    expect(checklist(d).map((i) => i.text)).toEqual(["Website for a bakery", "One page, with the family story on it", "Menu", "Contact form", "Family story", "WhatsApp order button"]);
  });
  it("orders questions by the fixed rule, five first and three with the quote", () => {
    const d = build();
    const first = d.questions.filter((q) => !q.withQuote);
    expect(first.map((q) => q.area)).toEqual(["pages", "features", "content", "deadline", "finish"]);
    expect(first.map((q) => settles(d, q))).toEqual([2, 2, 3, 2, 2]);
    expect(first.map(why)[2]).toBe("Can delay the launch");
    expect(d.questions.filter((q) => q.withQuote).map((q) => q.area)).toEqual(["budget", "contact", "style"]);
  });
  it("keeps both sides of the conflict as evidence", () => {
    const d = build();
    const i = d.items.find((x) => x.text === "One page or several")!;
    expect(i.spans.map((s) => BAKERY.slice(s.start, s.end))).toEqual(["Just one page", "The About page"]);
  });
  it("never puts a guess in the brief, and marks open fields", () => {
    const d = build();
    const text = briefText(d);
    for (const g of heldBack(d)) expect(text).not.toContain(g.text);
    expect(text).toContain("What counts as finished: To be confirmed");
    expect(briefRows(d).find((r) => r.name === "Not included")!.confirmed).toHaveLength(1);
  });
});

describe("labels are only ever lowered", () => {
  const m = "I want a blog and a shop.";
  const two = [line({}), line({ text: "Shop", quotes: ["a shop"] })];
  it("turns a line without real words into a guess", () => {
    const d = assemble(m, locate(m, [line({ text: "Forum", quotes: ["a forum"] })], []), ok);
    expect(d.items.some((i) => i.text === "Forum")).toBe(false);
    expect(d.guesses.map((g) => g.text)).toEqual(["Forum"]);
  });
  it("lowers what the Challenge step rejects or skips", () => {
    const d = assemble(m, locate(m, two, []), { ...ok, verdicts: [{ lineId: "L1", proves: false, reason: "Too weak." }] });
    expect(d.items.slice(0, 2).map((i) => [i.label, i.reasons[0]])).toEqual([["unclear", "Too weak."], ["unclear", "Not checked."]]);
  });
  it("lowers both sides of a conflict across areas without merging them", () => {
    const d = assemble(m, locate(m, [two[0], { ...two[1], area: "pages" }], []), { ...ok, conflicts: [{ lineIds: ["L1", "L2"], title: "x" }] });
    expect(d.items.slice(0, 2).map((i) => i.label)).toEqual(["unclear", "unclear"]);
  });
  it("confirms nothing when Challenge fails", () => {
    const d = assemble(m, locate(m, two, [{ text: "Blog", area: "features" }]), null);
    expect(counts(d).confirmed).toBe(0);
    expect(d.guesses).toHaveLength(1);
  });
});

describe("subtraction", () => {
  const m = "I want a blog. Maybe a shop.";
  const lines = [line({}), line({ text: "Shop", quotes: ["a shop"] })];
  const g = [{ text: "Blog with categories", area: "features" as const }];
  const held = (lineIds: (string | null)[]) => assemble(m, locate(m, lines, g), { ...ok, covers: lineIds.map((lineId) => ({ guessId: "G1", lineId })) }).guesses.length;
  it("removes a guess only when one confirmed line covers it", () => {
    expect(held(["L1"])).toBe(0);
    expect(held([null])).toBe(1);
    expect(held([])).toBe(1); // no answer
    expect(held(["L99"])).toBe(1); // invented id
    expect(held(["L2"])).toBe(1); // covered by an Unclear line
    expect(held(["L1", null])).toBe(1); // two answers
  });
  it("does not believe a link between unrelated lines", () => {
    const d = assemble(m, locate(m, lines, [{ text: "Newsletter signup", area: "features" }]), { ...ok, covers: [{ guessId: "G1", lineId: "L1" }] });
    expect(d.guesses).toHaveLength(1);
  });
  it("gives every open line and guess a question that can settle something", () => {
    const d = assemble(m, locate(m, lines, [...g, { text: "SEO setup", area: "other" }]), ok);
    for (const x of [...d.items.filter((i) => i.label !== "confirmed"), ...d.guesses]) expect(d.questions.some((q) => q.id === x.questionId)).toBe(true);
    for (const q of d.questions) expect(d.items.some((i) => i.questionId === q.id && i.label !== "confirmed")).toBe(true);
  });
});

describe("loose ends", () => {
  it("never become an empty Other details line", () => {
    const m = "I want a blog for my shop.";
    const g = [{ text: "Training video", area: "other" as const }];
    const alone = assemble(m, locate(m, [line({})], g), ok);
    const asked = assemble(m, locate(m, [line({})], g), { ...ok, questions: [{ text: "Do you need training?", area: "other", lineIds: [], missingIds: [], guessIds: ["G1"] }] });
    for (const d of [alone, asked]) expect(d.items.map((i) => i.text)).not.toContain("Other details");
    expect(asked.items.map((i) => i.text)).toContain("Not agreed: Training video");
  });
  it("never ask again about something the client already settled", () => {
    const m = "I want a home page and a contact page.";
    const pages = [line({ text: "Home page", quotes: ["a home page"], area: "pages" }), line({ text: "Contact page", quotes: ["a contact page"], area: "pages" })];
    const d = assemble(m, locate(m, pages, [{ text: "Three pages with an About page", area: "pages" }]), ok);
    expect(d.items.map((i) => i.text)).not.toContain("Which pages are needed");
    expect(d.questions.some((q) => q.text.includes("Three pages with an About page"))).toBe(true);
  });
});

describe("the five basics", () => {
  it("are listed as missing with starter questions when there is no AI", () => {
    const d = blankDraft("need website", "short");
    expect(counts(d)).toEqual({ confirmed: 0, unclear: 0, missing: 5, heldBack: 0 });
    expect(openQuestions(d)).toHaveLength(5);
  });
});

describe("what a person can do", () => {
  it("drops a reworded line to Unclear, and confirms it again with the client's words", () => {
    let d = editItem(build(), "L3", "Menu with prices");
    let i = d.items.find((x) => x.id === "L3")!;
    expect([i.label, i.origin]).toEqual(["unclear", "edit"]);
    expect(i.questionId).toBeTruthy();
    d = confirmItem(d, "L3");
    i = d.items.find((x) => x.id === "L3")!;
    expect([i.label, i.origin, i.byUser]).toEqual(["confirmed", "edit", true]);
  });
  it("cannot confirm a missing line without the client's words", () => {
    const d = build();
    const m = d.items.find((i) => i.label === "missing")!;
    expect(canConfirm(m)).toBe(false);
    expect(confirmItem(d, m.id)).toBe(d);
    expect(settleItem(d, m.id, "Client writes the text", " ", "2027-01-12")).toBe(d);
  });
  it("brings a guess back if its line is reopened", () => {
    let d = build();
    const i = d.items.find((x) => x.text === "How ordering works")!;
    d = settleItem(d, i.id, "WhatsApp button", "A button is enough", "2027-01-12");
    expect(counts(d).heldBack).toBe(7);
    expect(counts(markUnclear(d, i.id)).heldBack).toBe(8);
  });
  it("adds a line only with words that are in the message", () => {
    const d = blankDraft("I need a blog and a shop for my studio", "manual");
    expect(addItem(d, "features", "Blog", "a forum")).toBeNull();
    const e = addItem(d, "features", "Blog", "a blog")!;
    expect(counts(e)).toEqual({ confirmed: 0, unclear: 1, missing: 4, heldBack: 0 });
    expect(openQuestions(e)).toHaveLength(5);
  });
  it("reorders questions within their list", () => {
    const d = build();
    const [a, b] = d.questions;
    expect(moveQuestion(d, b.id, -1).questions.slice(0, 2)).toEqual([b, a]);
    expect(moveQuestion(d, a.id, -1)).toBe(d);
  });
});
