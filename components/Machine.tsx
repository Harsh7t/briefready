"use client";
import { useEffect, useRef, useState } from "react";
import type { Progress } from "./App.tsx";
import type { Machine as Engine } from "./machine.ts";

export const wantsStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Sits behind the paste and checking screens. If 3D is not available the page simply works without it. */
export default function Machine({ message, progress, bursting }: { message: string; progress: Progress | null; bursting: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [failed, setFailed] = useState(false);
  const [inStory, setInStory] = useState(false);

  useEffect(() => {
    let made: Engine | null = null;
    let gone = false;
    const css = getComputedStyle(document.documentElement);
    const [serif, sans] = ["--serif", "--sans"].map((v) => css.getPropertyValue(v) || "sans-serif");
    Promise.all([import("./machine.ts"), document.fonts.load(`700 40px ${serif}`), document.fonts.load(`600 40px ${sans}`)])
      .then(([m]) => {
        if (gone || !canvas.current) return;
        made = m.createMachine(canvas.current, serif, sans, wantsStill());
        setEngine(made);
      })
      .catch(() => setFailed(true));
    return () => {
      gone = true;
      made?.destroy();
    };
  }, []);

  useEffect(() => {
    if (!engine) return;
    const onScroll = () => {
      const p = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
      engine.setScroll(p);
      setInStory(p > 0.12);
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, [engine]);

  // The story below the form always tells the example. Up top, the plates are the visitor's own words.
  const shown = progress || !inStory ? message : "";
  useEffect(() => {
    const t = setTimeout(() => engine?.setMessage(shown), 120);
    return () => clearTimeout(t);
  }, [engine, shown]);
  useEffect(() => engine?.setProgress(progress), [engine, progress]);
  useEffect(() => { if (bursting) engine?.burst(); }, [engine, bursting]);

  return failed ? null : <canvas ref={canvas} className="stage" aria-hidden />;
}
