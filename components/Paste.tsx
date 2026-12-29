"use client";
import type { RefObject } from "react";
import { BAKERY } from "../lib/example.ts";
import { MAX_CHARS, STEPS, type Step } from "../lib/schema.ts";
import type { Progress } from "./App.tsx";
import { Key, tooLong } from "./bits.tsx";

type Heading = RefObject<HTMLHeadingElement | null>;

export default function Paste({ message, setMessage, check, heading }: { message: string; setMessage: (s: string) => void; check: () => void; heading: Heading }) {
  const over = message.length > MAX_CHARS;
  return (
    <main className="paste">
      <div className="intro">
        <h1 ref={heading} tabIndex={-1}>BriefReady</h1>
        <p className="promise">A client’s message becomes a brief that shows what they said, and what they didn’t.</p>
        <ul className="legend">
          <li><Key of="confirmed" /><span><b>Confirmed</b> by their exact words</span></li>
          <li><Key of="unclear" /><span><b>Unclear</b>, said but not settled</span></li>
          <li><Key of="missing" /><span><b>Missing</b>, never mentioned</span></li>
          <li><Key of="guess" /><span><b>Held back</b>, a guess kept out of your brief</span></li>
        </ul>
      </div>
      <form className="sheet" onSubmit={(e) => { e.preventDefault(); check(); }}>
        <label htmlFor="message">Paste one client message</label>
        <textarea id="message" className="q" value={message} onChange={(e) => setMessage(e.target.value)} aria-invalid={over} aria-describedby="count privacy"
          placeholder="Hi, I need a website for…" rows={9} />
        <p id="count" className={over ? "over" : "mut"} role={over ? "alert" : undefined}>
          {over ? tooLong(message.length) : `${message.length.toLocaleString("en")} of ${MAX_CHARS.toLocaleString("en")} characters`}
        </p>
        <div className="row">
          <button className="btn big" disabled={!message.trim() || over}>Check this message</button>
          <button type="button" className="btn big plain" onClick={() => setMessage(BAKERY)}>Try the bakery example</button>
        </div>
        <p id="privacy" className="privacy">
          Google Gemini processes this text and keeps it for a limited time to detect abuse. We hide common email and phone formats first and store nothing on our server. Your draft stays in this browser. Please remove anything confidential. English only for now.
        </p>
      </form>
    </main>
  );
}

const NAMES: Record<Step, string> = {
  prepare: "Hide emails and phone numbers",
  read: "List what the client said",
  guess: "Guess what a builder would assume",
  quotes: "Find each quote in the message",
  challenge: "Test every line and match the guesses",
  label: "Set the labels and order the questions",
};
const STATUS = { done: "Done", running: "Working", failed: "Did not finish", waiting: "Waiting" };

export function Checking({ message, progress, stop, heading }: { message: string; progress: Progress; stop: () => void; heading: Heading }) {
  return (
    <main className="checking">
      <div>
        <h1 ref={heading} tabIndex={-1}>Checking the message</h1>
        <ol className="steps">
          {STEPS.map((s) => {
            const status = progress[s] ?? "waiting";
            return <li key={s} className={status}><i aria-hidden /><span>{NAMES[s]}</span><span className="mut">{STATUS[status]}</span></li>;
          })}
        </ol>
        <button className="btn plain" onClick={stop}>Stop</button>
      </div>
      <blockquote className="q message">{message}</blockquote>
    </main>
  );
}
