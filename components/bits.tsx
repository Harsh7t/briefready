"use client";
import { useEffect, useRef, useState } from "react";
import { type Draft, type Item, MAX_CHARS } from "../lib/schema.ts";
import { canConfirm, confirmItem, editItem, markUnclear } from "../lib/draft.ts";

export type Change = (next: Draft, said?: string) => void;

const LABELS = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing", guess: "Held back" };
/** Shape and pattern carry the meaning as well as colour, and the word is always there for screen readers. */
export const Key = ({ of }: { of: keyof typeof LABELS }) => <i className={`key ${of}`} role="img" aria-label={LABELS[of]} />;

export const niceDate = (iso: string) => new Date(iso + "T00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function Origin({ item }: { item: Item }) {
  if (item.origin === "edit") return <span className="origin">Your edit{item.label === "confirmed" ? ", confirmed by you" : ""}</span>;
  if (item.origin === "reply") return <span className="origin">Client’s reply, {niceDate(item.answer!.date)}</span>;
  if (item.label === "missing") return null;
  return <span className="origin">First message{item.byUser && item.label === "confirmed" ? ", confirmed by you" : ""}</span>;
}

/** Edit, mark unclear and confirm. Used on the review screen and in the brief, so both behave the same. */
export function Actions({ draft, item, change, answer }: { draft: Draft; item: Item; change: Change; answer: () => void }) {
  const [text, setText] = useState<string | null>(null);
  if (text !== null)
    return (
      <form className="actions edit" onSubmit={(e) => {
        e.preventDefault();
        const next = editItem(draft, item.id, text);
        if (next !== draft) change(next, "Saved. Your wording is Unclear until you confirm it with the client’s words.");
        setText(null);
      }}>
        <label className="grow"><span className="sr">New wording for “{item.text}”</span>
          <input autoFocus value={text} maxLength={200} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setText(null)} />
        </label>
        <button className="btn small">Save</button>
        <button type="button" className="btn small plain" onClick={() => setText(null)}>Cancel</button>
      </form>
    );
  return (
    <div className="actions">
      {canConfirm(item) && <button className="btn small" onClick={() => change(confirmItem(draft, item.id), `Confirmed: ${item.text}.`)}>Confirm, the words prove it</button>}
      {item.label !== "confirmed" && <button className="btn small plain" onClick={answer}>Record an answer</button>}
      {item.label !== "missing" && <button className="btn small plain" onClick={() => setText(item.text)}>Edit</button>}
      {item.label === "confirmed" && <button className="btn small plain" onClick={() => change(markUnclear(draft, item.id), `${item.text} is now Unclear.`)}>Mark as unclear</button>}
    </div>
  );
}

export function CopyButton({ text, children }: { text: string; children: React.ReactNode }) {
  const [state, setState] = useState<"idle" | "copied" | "blocked">("idle");
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (state === "blocked") box.current?.select();
    if (state !== "copied") return;
    const t = setTimeout(() => setState("idle"), 2500);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <>
      <button className="btn" onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("copied");
        } catch {
          setState("blocked");
        }
      }}>{state === "copied" ? "Copied" : children}</button>
      <span className="sr" role="status">{state === "copied" ? "Copied to the clipboard" : ""}</span>
      {state === "blocked" && (
        <label className="blocked">Your browser blocked copying. The text is selected, so copy it from here.
          <textarea ref={box} readOnly rows={8} value={text} />
        </label>
      )}
    </>
  );
}

export const tooLong = (n: number) => `This is ${(n - MAX_CHARS).toLocaleString("en")} characters over the ${MAX_CHARS.toLocaleString("en")} limit. Shorten it before checking. We never cut a message for you.`;
