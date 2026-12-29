"use client";
import { type RefObject, useState } from "react";
import { addsDetail, briefRows, briefText, checklist, isOpen, words } from "../lib/draft.ts";
import type { Draft, Item } from "../lib/schema.ts";
import { Actions, type Change, CopyButton, Origin } from "./bits.tsx";

export default function Brief({ draft, change, answer, notes, setNotes, heading }: {
  draft: Draft; change: Change; answer: (q: string | null) => void; notes: string; setNotes: (s: string) => void; heading: RefObject<HTMLHeadingElement | null>;
}) {
  const [on, setOn] = useState<string | null>(null);
  const list = checklist(draft);
  const line = (row: string) => (i: Item) => (
    <li key={i.id}>
      <button className="pick" aria-expanded={on === i.id} onClick={() => setOn(on === i.id ? null : i.id)}>
        {isOpen(i)
          ? <><span className={addsDetail(row, i) ? undefined : "sr"}>{i.text}</span> <span className="tbc">To be confirmed</span> {words(draft, i).map((w) => <span key={w} className="q quote unclear">“{w}”</span>)}</>
          : <><span className="confirmed">{i.text}</span>{i.origin === "reply" && <span className="tag">New</span>}</>}
      </button>
      {on === i.id && <div className="detail">{i.reasons.map((r) => <p key={r}>{r}</p>)}<Origin item={i} /><Actions draft={draft} item={i} change={change} answer={() => answer(i.questionId)} /></div>}
    </li>
  );
  return (
    <div className="brief">
      <section>
        <div className="title"><h1 ref={heading} tabIndex={-1}>Project brief</h1><CopyButton text={briefText(draft, notes)}>Copy brief and checklist</CopyButton></div>
        <p className="lead">Select any line to edit it. Guesses never appear here.</p>
        <dl className="rows">
          {briefRows(draft).map((r) => (
            <div key={r.name}><dt>{r.name}</dt><dd>{r.confirmed.length + r.open.length ? <ul>{[...r.confirmed, ...r.open].map(line(r.name))}</ul> : <span className="tbc">To be confirmed</span>}</dd></div>
          ))}
        </dl>
        <label className="notes">Your own notes, added to the end of the copied brief<textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      </section>
      <aside>
        <h2>Deliverables checklist</h2>
        <p className="mut">Confirmed lines only</p>
        {list.length ? <ul>{list.map((i) => <li key={i.id}><i className="box" aria-hidden />{i.text}{i.origin === "reply" && <span className="tag">New</span>}</li>)}</ul> : <p>Nothing is confirmed yet, so there is nothing to promise.</p>}
      </aside>
    </div>
  );
}
