"use client";
import type { RefObject } from "react";
import { EXAMPLE } from "../lib/example.ts";
import { MAX_CHARS, STEPS, type Step } from "../lib/schema.ts";
import type { Progress } from "./App.tsx";
import { Key, tooLong } from "./bits.tsx";

type Heading = RefObject<HTMLHeadingElement | null>;

export default function Paste({ message, setMessage, check, heading }: { message: string; setMessage: (s: string) => void; check: () => void; heading: Heading }) {
  const over = message.length > MAX_CHARS;
  const start = () => {
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    document.getElementById("message")?.focus({ preventScroll: true });
  };
  return (
    <main className="landing">
      <section className="paste">
      <div className="work">
      <p className="logo"><span className="mark" aria-hidden><i /><i /><i /></span>BriefReady</p>
      <h1 ref={heading} tabIndex={-1}>What they said.<br />What they didn’t.</h1>
      <p className="promise">Paste a client’s message. Get a brief built only from their words, and the questions that settle the rest.</p>
      <form className="sheet" onSubmit={(e) => { e.preventDefault(); check(); }}>
        <label htmlFor="message">Paste one client message</label>
        <textarea id="message" className="q" value={message} onChange={(e) => setMessage(e.target.value)} aria-invalid={over} aria-describedby="count privacy"
          placeholder="Hi, I need a website for…" rows={5} />
        <p id="count" className={over ? "over" : "mut"} role={over ? "alert" : undefined}>
          {over ? tooLong(message.length) : `${message.length.toLocaleString("en")} of ${MAX_CHARS.toLocaleString("en")} characters`}
        </p>
        <div className="row">
          <button className="btn big" disabled={!message.trim() || over}>Check this message</button>
          <button type="button" className="btn big plain" onClick={() => setMessage(EXAMPLE)}>Try the hackathon example</button>
        </div>
        <p id="privacy" className="privacy">
          Use a made-up message, or take out anything private first. This text goes to Google Gemini’s free plan, where people may read it and Google may use it to improve its products. We hide common email and phone formats and store nothing on our server. Your draft stays in this browser. English only for now.
        </p>
      </form>
      </div>
      </section>
      <section className="scene"><div>
        <h2>We take the message apart.</h2>
        <p>One pass lists only what the client said. Another guesses, on purpose, everything a builder would assume.</p>
      </div></section>
      <section className="scene"><div>
        <h2>Every line needs their words.</h2>
        <ul>
          <li><Key of="confirmed" /><span><b>Confirmed</b> lines step forward. Their exact words prove them.</span></li>
          <li><Key of="unclear" /><span><b>Unclear</b> ones wait. “Maybe” is not a yes.</span></li>
        </ul>
      </div></section>
      <section className="scene"><div>
        <h2>Guesses stay outside.</h2>
        <p>Nobody asked for five pages or two rounds of changes. Each guess becomes a question for the client.</p>
      </div></section>
      <section className="scene"><div>
        <h2>What’s left is the brief.</h2>
        <p>Only what they said. Everything still open reads “To be confirmed”.</p>
        <button className="btn big" onClick={start}>Paste a message</button>
      </div></section>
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
    <main className="paste checking">
      <div className="work">
        <p className="logo"><span className="mark" aria-hidden><i /><i /><i /></span>BriefReady</p>
        <h1 ref={heading} tabIndex={-1}>Checking the message</h1>
        <ol className="steps">
          {STEPS.map((s) => {
            const status = progress[s] ?? "waiting";
            return <li key={s} className={status}><i aria-hidden /><span>{NAMES[s]}</span><span className="mut">{STATUS[status]}</span></li>;
          })}
        </ol>
        <button className="btn plain" onClick={stop}>Stop</button>
      </div>
    </main>
  );
}
