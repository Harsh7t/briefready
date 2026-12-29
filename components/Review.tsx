"use client";
import { type RefObject, useEffect, useRef, useState } from "react";
import { addItem, counts, heldBack, openQuestions, ROWS, words } from "../lib/draft.ts";
import type { Area, Draft, Item } from "../lib/schema.ts";
import { findVague } from "../lib/text.ts";
import { Actions, type Change, Key, niceDate, Origin } from "./bits.tsx";

/** The original message, cut at every highlight edge so overlapping highlights still work. Always plain text. */
function Message({ draft, selected, select }: { draft: Draft; selected: string | null; select: (id: string) => void }) {
  const { message, items } = draft;
  const vague = findVague(message);
  const box = useRef<HTMLDivElement>(null);
  const spans = items.flatMap((i) => i.spans.map((s) => ({ ...s, item: i })));
  const edges = [...new Set([0, message.length, ...spans.flatMap((s) => [s.start, s.end]), ...vague.flatMap((v) => [v.start, v.end])])].sort((a, b) => a - b);

  useEffect(() => {
    const el = box.current;
    const mark = el?.querySelector<HTMLElement>(".on");
    if (el && mark && el.scrollHeight > el.clientHeight) el.scrollTo({ top: mark.offsetTop - el.clientHeight / 3 });
  }, [selected]);

  return (
    <div className="q message" ref={box} tabIndex={0} role="region" aria-label="Client’s message">
      {edges.slice(0, -1).map((start, k) => {
        const end = edges[k + 1];
        const here = spans.filter((s) => s.start <= start && s.end >= end).map((s) => s.item);
        const item = here.find((i) => i.id === selected) ?? here.find((i) => i.label === "unclear") ?? here[0];
        const flag = vague.find((v) => v.start <= start && v.end >= end);
        const cls = [item?.label, item && item.id === selected && "on", flag && "vague"].filter(Boolean).join(" ");
        const text = message.slice(start, end);
        return cls ? <mark key={start} className={cls} title={flag?.leavesOpen} onClick={item && (() => select(item.id))}>{text}</mark> : <span key={start}>{text}</span>;
      })}
    </div>
  );
}

function Line({ draft, item, on, select, change, answer }: { draft: Draft; item: Item; on: boolean; select: (id: string | null) => void; change: Change; answer: (q: string | null) => void }) {
  return (
    <li className={on ? "line on" : "line"} id={`line-${item.id}`}>
      <button className="pick" aria-expanded={on} onClick={() => select(on ? null : item.id)}>
        <span>{item.kind === "exclude" && "Not included: "}{item.text}</span>
        {item.spans.length > 0 && <span className="q quote">{words(draft, item).map((w) => `“${w}”`).join(", ")}</span>}
      </button>
      {on && (
        <div className="detail">
          {item.reasons.map((r) => <p key={r}>{r}</p>)}
          {item.answer && <p className="q">“{item.answer.text}”<br /><span className="origin">Client, {niceDate(item.answer.date)}</span></p>}
          <Origin item={item} />
          <Actions draft={draft} item={item} change={change} answer={() => answer(item.questionId)} />
        </div>
      )}
    </li>
  );
}

function AddLine({ draft, change }: { draft: Draft; change: Change }) {
  const [text, setText] = useState("");
  const [quote, setQuote] = useState("");
  const [area, setArea] = useState<Area>("features");
  const [error, setError] = useState(false);
  return (
    <details className="add" open={draft.mode === "manual"}>
      <summary>Add a line we missed</summary>
      <form onSubmit={(e) => {
        e.preventDefault();
        const next = addItem(draft, area, text, quote);
        setError(!next);
        if (!next) return;
        change(next, `Added “${text.trim()}” as Unclear. Confirm it if the words prove it.`);
        setText("");
        setQuote("");
      }}>
        <label>What the client said they need<input required maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder="Contact form" /></label>
        <label>Their exact words<input required value={quote} onChange={(e) => { setQuote(e.target.value); setError(false); }} aria-invalid={error} aria-describedby={error ? "add-error" : undefined} placeholder="a contact form" />
          {error && <span id="add-error" className="over" role="alert">Those words are not in the message. Copy them exactly, including capitals.</span>}
        </label>
        <label>Goes under<select value={area} onChange={(e) => setArea(e.target.value as Area)}>{ROWS.map(([a, name]) => <option key={a} value={a}>{name}</option>)}</select></label>
        <button className="btn small">Add line</button>
      </form>
    </details>
  );
}

export default function Review({ draft, change, answer, selected, select, heading, next }: {
  draft: Draft; change: Change; answer: (q: string | null) => void; selected: string | null; select: (id: string | null) => void; heading: RefObject<HTMLHeadingElement | null>; next: () => void;
}) {
  const n = counts(draft);
  const vague = [...new Map(findVague(draft.message).map((v) => [v.word.toLowerCase(), v])).values()];
  const guesses = heldBack(draft);
  const pick = (id: string) => {
    select(id);
    requestAnimationFrame(() => document.getElementById(`line-${id}`)?.scrollIntoView({ block: "nearest" }));
  };
  const list = (label: Item["label"], name: string, empty: string) => (
    <section aria-labelledby={`h-${label}`} className="group">
      <h2 id={`h-${label}`}><Key of={label} />{name}, {n[label]}</h2>
      {n[label] === 0 && <p className="mut empty">{empty}</p>}
      <ul>{draft.items.filter((i) => i.label === label).map((i) => <Line key={i.id} {...{ draft, item: i, change, answer, select }} on={selected === i.id} />)}</ul>
    </section>
  );
  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="sr">Review</h1>
      <div className="review">
        <section className="said" aria-label="Original message">
          <h2>Client’s message</h2>
          <Message draft={draft} selected={selected} select={pick} />
          {vague.length > 0 && (
            <details className="vaguelist">
              <summary>{vague.length} vague {vague.length === 1 ? "word" : "words"}, and what {vague.length === 1 ? "it leaves" : "they leave"} open</summary>
              <dl>{vague.map((v) => <div key={v.start}><dt className="q">“{v.word}”</dt><dd>{v.leavesOpen}</dd></div>)}</dl>
            </details>
          )}
        </section>
        <div className="lists">
          <div>{list("confirmed", "Confirmed", "Nothing yet. Open an unclear line and confirm it if the client’s words prove it.")}<AddLine draft={draft} change={change} /></div>
          <div>
            {list("unclear", "Unclear", "Nothing the client said is in doubt.")}
            {list("missing", "Missing", "No open decisions left.")}
          </div>
        </div>
        <section className="held" aria-labelledby="h-held">
          <h2 id="h-held"><Key of="guess" />Held back, {n.heldBack}</h2>
          <p className="mut">{guesses.length ? "The AI assumed these. The client did not say them. They are not in your brief." : "No assumptions are waiting. Anything a builder might guess has been settled or was not drafted."}</p>
          <ul>{guesses.map((g) => <li key={g.id}><button className="pick" onClick={() => answer(g.questionId)}><span>{g.text}</span><span className="sr">. Go to the question that settles it</span></button></li>)}</ul>
          <button className="btn" onClick={next}>{openQuestions(draft).length ? `See the ${openQuestions(draft).length} questions` : "See the questions"}</button>
        </section>
      </div>
    </>
  );
}
