"use client";
import { type RefObject, useEffect, useRef, useState } from "react";
import { heldBack, moveQuestion, openItems, openQuestions, questionsText, settleItem, settles, updateQuestion, words } from "../lib/draft.ts";
import { why } from "../lib/label.ts";
import type { Draft, Item, Question } from "../lib/schema.ts";
import { findHedge, findVague } from "../lib/text.ts";
import { type Change, CopyButton, Key, niceDate } from "./bits.tsx";

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d={d} /></svg>;

const today = () => new Date().toLocaleDateString("en-CA"); // yyyy-mm-dd in local time

function Settle({ draft, item, reply, date, change }: { draft: Draft; item: Item; reply: string; date: string; change: Change }) {
  const [text, setText] = useState("");
  const [exclude, setExclude] = useState(false);
  const before = heldBack(draft).length;
  return (
    <form className="settle" onSubmit={(e) => {
      e.preventDefault();
      const next = settleItem(draft, item.id, text, reply, date, exclude ? "exclude" : "include");
      const gone = before - heldBack(next).length;
      if (next !== draft) change(next, `Confirmed: ${text.trim()}.${gone ? ` ${gone} held-back ${gone === 1 ? "guess" : "guesses"} discarded.` : ""}`);
    }}>
      <p><Key of={item.label} />{item.text}{item.spans.length > 0 && <span className="q quote"> {words(draft, item).map((w) => `“${w}”`).join(", ")}</span>}</p>
      <label>What did they decide?<input required maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write it as it should read in the brief" /></label>
      <div className="row">
        <label className="check"><input type="checkbox" checked={exclude} onChange={(e) => setExclude(e.target.checked)} />They do not want this</label>
        <button className="btn small" disabled={!reply.trim() || !date}>Confirm this line</button>
      </div>
    </form>
  );
}

function Answer({ draft, q, last, remember, change, close }: { draft: Draft; q: Question; last: string; remember: (s: string) => void; change: Change; close: () => void }) {
  const [reply, setReply] = useState("");
  const [date, setDate] = useState(today);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus(), []);
  const hedge = findHedge(reply);
  const vague = findVague(reply)[0];
  return (
    <div className="answer">
      <label>Paste the client’s reply<textarea ref={box} className="q" rows={3} value={reply} onChange={(e) => { setReply(e.target.value); remember(e.target.value); }} /></label>
      {!reply && last && <button className="btn small plain" onClick={() => setReply(last)}>Use the same reply as before</button>}
      <label className="date">Date of the reply<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <div role="status">
        {hedge && <p className="warn">They said “{hedge}”. That may not be a decision yet. Confirm only what is settled.</p>}
        {!hedge && vague && <p className="warn">“{vague.word}” can mean different things. {vague.leavesOpen}</p>}
      </div>
      <p className="mut">{reply.trim() ? "Confirm only the lines this reply settles. Their words and the date stay with each line." : "Paste their words first. A line cannot be confirmed without them."}</p>
      {openItems(draft, q).map((i) => <Settle key={i.id} {...{ draft, reply, date, change }} item={i} />)}
      <button className="btn small plain" onClick={close}>Close</button>
    </div>
  );
}

export default function Questions({ draft, change, greeting, setGreeting, answering, setAnswering, heading, next }: {
  draft: Draft; change: Change; greeting: string; setGreeting: (s: string) => void; answering: string | null; setAnswering: (id: string | null) => void; heading: RefObject<HTMLHeadingElement | null>; next: () => void;
}) {
  const [last, setLast] = useState("");
  const open = openQuestions(draft);
  const first = open.filter((q) => !q.withQuote);
  const later = open.filter((q) => q.withQuote);
  const removed = draft.questions.filter((q) => q.removed && openItems(draft, q).length);
  const answered = draft.items.filter((i) => i.origin === "reply" && i.label === "confirmed");

  useEffect(() => {
    if (answering) document.getElementById(`question-${answering}`)?.scrollIntoView({ block: "start" });
  }, [answering]);

  const list = (qs: Question[]) => (
    <ol className="questions">
      {qs.map((q, k) => {
        const n = settles(draft, q);
        const guesses = heldBack(draft).filter((g) => g.questionId === q.id);
        return (
          <li key={q.id} id={`question-${q.id}`}>
            <span className="num" aria-hidden>{k + 1}</span>
            <div>
              <label><span className="sr">Question {k + 1}</span>
                <textarea className="ask" value={q.text} maxLength={500} onChange={(e) => change(updateQuestion(draft, q.id, { text: e.target.value }))} />
              </label>
              <p className="why"><b>{why(q)}.</b> Settles {n} open {n === 1 ? "item" : "items"}: {[...openItems(draft, q), ...guesses].map((x, j) => <span key={x.id}>{j > 0 && ", "}<Key of={"label" in x ? x.label : "guess"} />{x.text}</span>)}</p>
              {answering === q.id
                ? <Answer {...{ draft, q, last, change }} remember={setLast} close={() => setAnswering(null)} />
                : <div className="actions">
                    <button className="btn small plain" onClick={() => setAnswering(q.id)}>Record the answer</button>
                    <span className="tools">
                      <button disabled={k === 0} title="Move up" aria-label={`Move question ${k + 1} up`} onClick={() => change(moveQuestion(draft, q.id, -1))}><Icon d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></button>
                      <button disabled={k === qs.length - 1} title="Move down" aria-label={`Move question ${k + 1} down`} onClick={() => change(moveQuestion(draft, q.id, 1))}><Icon d="M8 3v10M3.5 8.5 8 13l4.5-4.5" /></button>
                      <button title="Remove" aria-label={`Remove question ${k + 1}`} onClick={() => change(updateQuestion(draft, q.id, { removed: true }), "Question removed. What it asks about stays open in the brief.")}><Icon d="m4 4 8 8M12 4l-8 8" /></button>
                    </span>
                  </div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
  return (
    <div className="asking">
      <div className="top">
        <h1 ref={heading} tabIndex={-1}>Questions for your client</h1>
        <p className="lead">{first.length ? "Answers that change what gets built come first, then what can delay the launch, then when it is done." : open.length ? "Everything that changes the build is settled. These can go with your quote."
          : removed.length ? "You removed every open question. Put one back below to ask it." : "Nothing is open. Your brief is based on what the client has said."}</p>
      </div>
      {first.length > 0 && <>
        <section className="first" aria-label="Send first">{list(first)}</section>
        <aside className="outbox">
          <h2>Your message to the client</h2>
          <label><span className="sr">Opening line</span><textarea value={greeting} onChange={(e) => setGreeting(e.target.value)} /></label>
          <ol className="preview">{first.map((q) => <li key={q.id}>{q.text}</li>)}</ol>
          <CopyButton text={questionsText(greeting, first)}>{first.length === 1 ? "Copy the message" : `Copy all ${first.length}`}</CopyButton>
          <p className="mut">Nothing is sent for you. Paste it into the chat or email you already use.</p>
        </aside>
      </>}
      <div className="rest">
      {later.length > 0 && <section><div className="title"><h2>Raise with your quote</h2><CopyButton text={questionsText("", later)}>{later.length === 1 ? "Copy the question" : `Copy these ${later.length}`}</CopyButton></div>{list(later)}</section>}
      {removed.length > 0 && <section><h2>Removed</h2><ul className="plainlist">{removed.map((q) => <li key={q.id}><span>{q.text}</span><button className="btn small plain" onClick={() => change(updateQuestion(draft, q.id, { removed: false }), "Question put back.")}>Put back</button></li>)}</ul></section>}
      {answered.length > 0 && <section><h2>Settled by the client</h2><ul className="plainlist">{answered.map((i) => <li key={i.id}><span><Key of="confirmed" />{i.text}<br /><span className="q quote">“{i.answer!.text}”</span> <span className="origin">{niceDate(i.answer!.date)}</span></span></li>)}</ul></section>}
      <p className="onward"><button className="btn" onClick={next}>See the brief</button></p>
      </div>
    </div>
  );
}
