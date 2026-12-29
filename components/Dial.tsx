"use client";
// The instrument. The words inside it are the visitor's own message, drawn as bars. Vague words are
// hatched as they type, by the same code the check uses. The six ring segments are the six checking
// steps. Guesses orbit outside, because they are kept out of the brief. Drawn by us; moved by anime.js.
import { animate, createScope, stagger, svg } from "animejs";
import { useEffect, useMemo, useRef } from "react";
import { BAKERY } from "../lib/example.ts";
import { STEPS } from "../lib/schema.ts";
import { findQuote, findVague } from "../lib/text.ts";
import type { Progress } from "./App.tsx";

type Bar = { x: number; y: number; w: number; row: number; kind: string };
const ROWS = 13;
const SAMPLE = [["confirmed", ["website for my bakery", "our menu", "a contact form", "tell our family story", "No online payments for now", "I’ll send the photos"]],
  ["unclear", ["clean, modern", "Just one page", "The About page", "maybe through WhatsApp", "before we open next month", "simple", "affordable"]]] as const;

function layout(message: string): Bar[] {
  const text = message.trim() ? message : BAKERY;
  const marks = message.trim()
    ? findVague(text).map((v) => ({ ...v, kind: "unclear" }))
    : SAMPLE.flatMap(([kind, quotes]) => quotes.map((q) => ({ ...findQuote(text, q)!, kind })));
  const words = [...text.slice(0, 900).matchAll(/\S+/g)];
  const kindOf = (from: number, to: number) => marks.find((m) => m.start < to && m.end > from)?.kind ?? "";
  // Largest bars that still fit the whole message. A long one fills the glass and stops.
  for (let unit = 11; ; unit -= 0.4) {
    const lines: Omit<Bar, "y">[][] = [];
    let k = 0;
    const used = Math.min(ROWS, Math.ceil(ROWS * (unit < 5.4 ? 1 : (unit * text.length) / 2300)));
    for (let row = 0; row < used && k < words.length; row++) {
      const half = Math.sqrt(128 ** 2 - ((row - (used - 1) / 2) * 17) ** 2) - 6;
      const line: Omit<Bar, "y">[] = [];
      let x = 0;
      for (; k < words.length; k++) {
        const w = Math.min(words[k][0].length, 14) * unit;
        if (x + w > half * 2) break;
        line.push({ x, w, row, kind: kindOf(words[k].index, words[k].index + words[k][0].length) });
        x += w + 5;
      }
      lines.push(line.map((b) => ({ ...b, x: b.x - (x - 5) / 2 }))); // centre each row
    }
    if (k === words.length || unit < 5.4) return lines.flatMap((line, row) => line.map((b) => ({ ...b, y: (row - (lines.length - 1) / 2) * 17 })));
  }
}
// Rounded, so the server and the browser print the same number.
const point = (deg: number, r: number) => [Math.cos((deg * Math.PI) / 180) * r, Math.sin((deg * Math.PI) / 180) * r].map((n) => n.toFixed(2)).join(" ");
const arc = (from: number, to: number, r: number) => `M${point(from, r)}A${r} ${r} 0 0 1 ${point(to, r)}`;

export default function Dial({ message, progress }: { message: string; progress?: Progress }) {
  const root = useRef<SVGSVGElement>(null);
  const bars = useMemo(() => layout(message), [message]);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const scope = createScope({ root: root as React.RefObject<SVGSVGElement> }).add(() => {
      animate(svg.createDrawable(".arc"), { draw: ["0 0", "0 1"], duration: 900, delay: stagger(90), ease: "inOut(3)" });
      animate(".tick", { opacity: [0.25, 1, 0.25], duration: 2400, delay: stagger(20), loop: true, ease: "inOutSine" });
      animate(".ticks", { rotate: 360, duration: 90000, loop: true, ease: "linear" });
      animate(".orbit", { rotate: -360, duration: 60000, loop: true, ease: "linear" });
      animate(".guess", { scale: [0, 1], duration: 900, delay: stagger(110, { start: 500 }), ease: "outBack" });
      animate(".scan", { translateY: [-118, 118], opacity: [0, 1, 1, 0], duration: 3200, loop: true, loopDelay: 500, ease: "inOutSine" });
      animate(".row", { opacity: [0.75, 1, 0.75], duration: 1500, delay: stagger(190), loop: true, loopDelay: 1100, ease: "inOutSine" });
    });
    return () => scope.revert();
  }, []);

  return (
    <svg ref={root} className={progress ? "dial busy" : "dial"} viewBox="-230 -230 460 460" aria-hidden>
      <defs>
        <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#5a2a20" /><rect width="3" height="7" fill="#ff7a5c" /></pattern>
      </defs>
      <g className="orbit">{[8, 62, 131, 187, 243, 305].map((a, i) => { const [x, y] = point(a, 212).split(" "); return <circle key={a} className="guess" cx={x} cy={y} r={i % 2 ? 6 : 9} />; })}</g>
      {STEPS.map((s, i) => <path key={s} className={`arc ${progress ? progress[s] ?? "waiting" : ["yes", "maybe", "yes", "maybe", "yes", "none"][i]}`} d={arc(i * 60 - 88, i * 60 - 32, 184)} />)}
      <g className="ticks">{Array.from({ length: 120 }, (_, i) => <path key={i} className="tick" d={`M${point(i * 3, i % 10 ? 164 : 158)}L${point(i * 3, 172)}`} />)}</g>
      <circle className="glass" r="148" />
      {Array.from({ length: ROWS }, (_, row) => (
        <g key={row} className="row">{bars.filter((b) => b.row === row).map((b) => <rect key={b.x} className={`word ${b.kind}`} x={b.x.toFixed(1)} y={(b.y - 5).toFixed(1)} width={b.w.toFixed(1)} height="10" />)}</g>
      ))}
      <path className="scan" d="M-142 0H142" />
    </svg>
  );
}
