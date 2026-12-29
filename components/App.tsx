"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { counts, openQuestions } from "../lib/draft.ts";
import { blankDraft } from "../lib/label.ts";
import { type CheckEvent, Draft, type Step, type StepStatus } from "../lib/schema.ts";
import Brief from "./Brief.tsx";
import Machine, { wantsStill } from "./Machine.tsx";
import Paste, { Checking } from "./Paste.tsx";
import Questions from "./Questions.tsx";
import Review from "./Review.tsx";

const STORE = "briefready-draft-1";
const GREETING = "Hi! Thanks for your message. A few quick questions so I can price this properly:";
type View = "paste" | "checking" | "review" | "questions" | "brief";
export type Progress = Partial<Record<Step, StepStatus>>;
const PATIENCE_MS = 125_000;

/** Ask our server to check the message. Resolves to a draft, or to a reason why the AI could not be used. */
async function requestCheck(message: string, signal: AbortSignal, onStep: (s: Step, status: StepStatus) => void): Promise<Draft | "busy" | "down"> {
  const res = await fetch("/api/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message }), signal });
  if (res.status === 429) return "busy";
  if (!res.ok || !res.body) return "down";
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return "down";
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop()!;
    for (const line of lines.filter(Boolean)) {
      const e = JSON.parse(line) as CheckEvent | { type: "unavailable" };
      if (e.type === "step") onStep(e.step, e.status);
      else return e.type === "result" ? e.draft : "down";
    }
  }
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("paste");
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [greeting, setGreeting] = useState(GREETING);
  const [notes, setNotes] = useState("");
  const [progress, setProgress] = useState<Progress>({});
  const [said, setSaid] = useState("");
  const [answering, setAnswering] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [bursting, setBursting] = useState(false);
  const [fresh, setFresh] = useState(false); // play the highlighter once, on a new result
  const [undo, setUndo] = useState<Draft | null>(null);
  const abort = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // Drafts live only in this browser.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null");
      const d = Draft.safeParse(saved?.draft);
      if (d.success) {
        setDraft(d.data);
        setMessage(d.data.message);
        setNotes(String(saved.notes ?? ""));
        setGreeting(String(saved.greeting ?? GREETING));
        setView("review");
      }
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      if (draft) localStorage.setItem(STORE, JSON.stringify({ draft, notes, greeting }));
      else localStorage.removeItem(STORE);
    } catch {} // storage blocked or full: the page still works, it just will not survive a refresh
  }, [ready, draft, notes, greeting]);

  /** Change screen. The heading takes focus, unless we are jumping to a reply box that takes it instead. */
  const go = useCallback((next: View, toTop = true) => {
    setView(next);
    setSaid("");
    setFresh(false);
    if (toTop) requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      heading.current?.focus();
    });
  }, []);
  const change = useCallback((next: Draft, text = "") => {
    setUndo(draft);
    setDraft(next);
    setSaid(text);
  }, [draft]);

  async function run(text: string) {
    setProgress({});
    setSaid("");
    setUndo(null);
    setSelected(null);
    setAnswering(null);
    go("checking");
    const control = (abort.current = new AbortController());
    const timer = setTimeout(() => control.abort("slow"), PATIENCE_MS);
    let result: Draft | "busy" | "down";
    try {
      result = await requestCheck(text, control.signal, (s, status) => setProgress((p) => ({ ...p, [s]: status })));
    } catch {
      if (control.signal.reason === "stopped") return;
      result = "down";
    } finally {
      clearTimeout(timer);
    }
    if (typeof result === "string") {
      const reason = result === "busy" ? "You have run several checks in a short time, so the AI check is paused for up to ten minutes." : "The AI check is not available right now.";
      result = blankDraft(text, "manual", [`${reason} You can still work by hand: vague words are marked, and you can add lines from the client’s words.`]);
    }
    if (!wantsStill()) {
      setBursting(true);
      await new Promise((r) => setTimeout(r, 800));
      setBursting(false);
      if (control.signal.aborted && control.signal.reason === "stopped") return;
    }
    setDraft(result);
    setNotes("");
    setGreeting(GREETING);
    go("review");
    setFresh(true);
  }
  function startOver() {
    if (!window.confirm("Start a new message? This draft will be deleted from your browser.")) return;
    setDraft(null);
    setMessage("");
    setNotes("");
    setSaid("");
    setUndo(null);
    go("paste");
  }

  if (!ready) return <main className="paste" />;
  // One machine behind both screens, so it carries on turning when the check starts.
  if (view === "paste" || view === "checking" || !draft) {
    const checking = view === "checking";
    return <>
      <Machine message={message} progress={checking ? progress : null} bursting={bursting} />
      {checking ? <Checking message={message} progress={progress} heading={heading} stop={() => { abort.current?.abort("stopped"); go(draft ? "review" : "paste"); }} />
        : <Paste message={message} setMessage={setMessage} check={() => run(message)} heading={heading} />}
    </>;
  }

  const d = draft;
  const n = counts(d);
  const tabs = [["review", "Review", n.confirmed + n.unclear + n.missing], ["questions", "Questions", openQuestions(d).length], ["brief", "Brief", null]] as const;
  const answer = (questionId: string | null) => {
    setAnswering(questionId);
    go("questions", !questionId);
  };
  return (
    <>
      <header className="bar">
        <span className="logo"><span className="mark" aria-hidden><i /><i /><i /></span>BriefReady</span>
        <nav aria-label="Steps">
          {tabs.map(([id, name, count]) => (
            <button key={id} aria-current={view === id ? "page" : undefined} onClick={() => go(id)}>{name}{count !== null && <span className="count">{count}</span>}</button>
          ))}
        </nav>
        <button className="new" onClick={startOver}>New message</button>
      </header>
      <main>
        {d.notices.map((x) => <p className="notice" key={x}>{x}</p>)}
        {d.mode === "manual" && <p className="notice act"><button className="btn small" onClick={() => window.confirm("Run the AI check again? It replaces this draft.") && run(d.message)}>Try the AI check again</button></p>}
        {view === "review" && <Review fresh={fresh} draft={d} change={change} answer={answer} selected={selected} select={setSelected} heading={heading} next={() => go("questions")} />}
        {view === "questions" && <Questions draft={d} change={change} greeting={greeting} setGreeting={setGreeting} answering={answering} setAnswering={setAnswering} heading={heading} next={() => go("brief")} />}
        {view === "brief" && <Brief draft={d} change={change} answer={answer} notes={notes} setNotes={setNotes} heading={heading} />}
      </main>
      <div className="toast" role="status">{said && <><span>{said}</span>{undo && <button onClick={() => { setDraft(undo); setUndo(null); setSaid("Undone."); }}>Undo</button>}<button aria-label="Dismiss" onClick={() => setSaid("")}>×</button></>}</div>
    </>
  );
}
