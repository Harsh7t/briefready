// The 3D machine. Its plates carry the client's words. It is our own model, built from simple shapes here.
// three.js draws it, anime.js times it. Loaded only after the form is ready, so it never delays the page.
import { animate, createTimeline } from "animejs";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { EXAMPLE } from "../lib/example.ts";
import { STEPS } from "../lib/schema.ts";
import { findQuote, findVague } from "../lib/text.ts";
import type { Progress } from "./App.tsx";

const YELLOW = 0xffde3b, CORAL = 0xff6a4d, LIGHT = 0xf6f4f0, NIGHT = 0x151514, GREY = 0x353330, PEACH = 0xffc9a6;
const SAID = ["website for our college hackathon", "the schedule", "a sign-up form", "list the judging criteria", "No online payments for now", "I’ll send the logos"];
const UNCLEAR = ["clean, modern", "Just one page", "The Rules page", "maybe through Discord", "before registrations open next month", "simple", "affordable"];
const GUESSES = ["Five separate pages", "Team matching built in", "Client writes the rules text", "Admin panel", "Delivery in two weeks", "Two rounds of changes", "Hosting included", "Sign-ups by email"];

// ---------- Laying the words out in the round window ----------
type Plate = { text: string; x: number; y: number; w: number; kind: "yes" | "maybe" | ""; line: number; indent: number };
const ROWS = 13, STEP = 17;
function layout(message: string): Plate[] {
  const own = message.trim().length > 0;
  const text = own ? message : EXAMPLE;
  // The visitor's own message has only been searched for vague words so far. The example shows a finished check.
  const marks = own
    ? findVague(text).map((v) => ({ start: v.start, end: v.end, kind: "maybe" as const, line: -1 }))
    : [...SAID.map((q, line) => ({ ...findQuote(text, q)!, kind: "yes" as const, line })), ...UNCLEAR.map((q) => ({ ...findQuote(text, q)!, kind: "maybe" as const, line: -1 }))];
  const words = [...text.slice(0, 900).matchAll(/\S+/g)];
  for (let unit = 8.4; ; unit -= 0.3) {
    const rows: Plate[][] = [];
    const indents = new Map<number, number>();
    const need = words.reduce((n, w) => n + Math.min(w[0].length, 14) * unit + 6, 0);
    const used = Math.min(ROWS, Math.max(1, Math.ceil(need / 205)));
    let k = 0;
    for (let r = 0; r < used && k < words.length; r++) {
      const half = Math.sqrt(132 ** 2 - ((r - (used - 1) / 2) * STEP) ** 2) - 6;
      const row: Plate[] = [];
      let x = 0;
      for (; k < words.length; k++) {
        const w = Math.max(9, Math.min(words[k][0].length, 14) * unit);
        if (x + w > half * 2 && row.length) break;
        const from = words[k].index, to = from + words[k][0].length;
        const mark = marks.find((m) => m.start < to && m.end > from);
        const line = mark?.line ?? -1;
        const indent = indents.get(line) ?? 0;
        indents.set(line, indent + w + 4);
        row.push({ text: words[k][0], x: x + w / 2, y: 0, w, kind: mark?.kind ?? "", line, indent: indent + w / 2 });
        x += w + 4;
      }
      rows.push(row.map((p) => ({ ...p, x: p.x - (x - 4) / 2 })));
    }
    if (k >= words.length || unit < 4.6) return rows.flatMap((row, r) => row.map((p) => ({ ...p, y: ((rows.length - 1) / 2 - r) * STEP })));
  }
}

// ---------- Shapes ----------
function ring(inner: number, outer: number, depth: number, from = 0, to = Math.PI * 2, bevel = 1.2) {
  const s = new THREE.Shape();
  const full = to - from > 6.28;
  s.absarc(0, 0, outer, from, to, false);
  if (full) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
    s.holes.push(hole);
  } else s.absarc(0, 0, inner, to, from, true);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: full ? 72 : 24 }).translate(0, 0, -depth / 2);
}
function gear(inner: number, outer: number, teeth: number, depth: number) {
  const s = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2, d = (Math.PI * 2) / teeth;
    for (const [t, r] of [[0, outer - 13], [0.14, outer], [0.5, outer], [0.64, outer - 13]] as const)
      s[i || t ? "lineTo" : "moveTo"](Math.cos(a + d * t) * r, Math.sin(a + d * t) * r);
  }
  s.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 1, bevelThickness: 1, bevelSegments: 1, curveSegments: 72 }).translate(0, 0, -depth / 2);
}

const rounded = (w: number, h: number, r: number) => {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y)
    .lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
};

// Drawn, not photographed: every surface is one of three flat tones, and the light stays put while the machine turns.
function ink(dark: number, mid: number, high: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { dark: { value: new THREE.Color(dark) }, mid: { value: new THREE.Color(mid) }, high: { value: new THREE.Color(high) }, fade: { value: 1 } },
    vertexShader: "varying vec3 n; void main() { n = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 n; uniform vec3 dark, mid, high; uniform float fade;
      float cut(float edge, float v) { float w = max(fwidth(v), 0.002); return smoothstep(edge - w, edge + w, v); }
      void main() {
        vec3 k = normalize(n);
        float a = dot(k, vec3(-0.6, 0.8, 0.0)), b = dot(k, vec3(0.86, 0.46, -0.2)), t = dot(k, vec3(0.25, 0.96, -0.1));
        vec3 c = mix(dark, mid, max(cut(0.37, a), cut(0.52, b)));
        c = mix(c, high, max(cut(0.87, a), max(cut(0.955, b), cut(0.85, t))));
        gl_FragColor = vec4(c, fade);
        #include <colorspace_fragment>
      }`,
  });
}
// The light around one ring segment. Cheaper than blooming the whole picture, and it keeps every edge sharp.
function halo(from: number, to: number) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { color: { value: new THREE.Color() }, power: { value: 0 }, from: { value: from }, to: { value: to } },
    vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 p; uniform vec3 color; uniform float power, from, to;
      void main() {
        float r = length(p), mid = (from + to) / 2.0, a = atan(p.y, p.x) - mid;
        a = abs(mod(a + 3.14159, 6.28318) - 3.14159);
        float past = max(0.0, a - (to - from) / 2.0) * r;
        float d = length(vec2(r - 186.0, past));
        gl_FragColor = vec4(color, power * (0.55 * exp(-d * 0.42) + 0.22 * exp(-d * 0.13)) * (1.0 - smoothstep(20.0, 34.0, d)));
        #include <colorspace_fragment>
      }`,
  });
  return { mat, mesh: new THREE.Mesh(new THREE.RingGeometry(150, 222, 48, 1, from - 0.2, to - from + 0.4), mat) };
}

// ---------- The pose. Everything that moves is one of these numbers. ----------
const START = { apart: 0, sort: 0, guess: 0.45, brief: 0, rx: 0.16, ry: -0.5, zoom: 1, glow: 1 };
type Pose = typeof START;

export type Machine = ReturnType<typeof createMachine>;
export function createMachine(canvas: HTMLCanvasElement, serif: string, sans: string, still: boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 50, 6000);
  // The pivot turns; the body slides inside it, so the machine turns about its middle even when apart.
  const pivot = new THREE.Group(), body = new THREE.Group();
  pivot.add(body);
  scene.add(pivot);

  const metal = ink(NIGHT, GREY, PEACH);
  const darker = ink(NIGHT, 0x232220, GREY);
  const edge = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true });
  // depth: where the part sits. spin: how fast it turns.
  const parts: { node: THREE.Object3D; depth: number; spin: number }[] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.Material, depth: number, spin = 0, node = new THREE.Group()) => {
    node.add(new THREE.Mesh(g, m), new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), edge));
    if (!node.parent) {
      body.add(node);
      parts.push({ node, depth, spin });
    }
    return node;
  };

  // Six segments, one for each checking step.
  const bezel = new THREE.Group();
  const segments = STEPS.map((_, i) => {
    const top = Math.PI / 2 - (i * Math.PI) / 3; // clockwise from the top
    const from = top - Math.PI / 3 + 0.022, to = top - 0.022;
    const mat = new THREE.MeshBasicMaterial({ color: GREY, transparent: true });
    const glow = halo(from, to);
    glow.mesh.position.z = -3;
    bezel.add(glow.mesh, new THREE.Mesh(ring(184, 188, 3, from, to, 0), mat));
    return { mat, glow: glow.mat, power: 0 };
  });
  body.add(bezel);
  parts.push({ node: bezel, depth: 34, spin: 0 });

  const ticks = new THREE.Group();
  const tickMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 11), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }), 180);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 180; i++) tickMesh.setMatrixAt(i, m4.makeRotationZ((i / 180) * Math.PI * 2).multiply(new THREE.Matrix4().makeTranslation(0, i % 15 ? 171 : 169, 0).multiply(new THREE.Matrix4().makeScale(1, i % 15 ? 1 : 1.5, 1))));
  ticks.add(tickMesh);
  body.add(ticks);
  parts.push({ node: ticks, depth: 26, spin: 0.05 });

  const round = (count: number, make: (angle: number) => THREE.BufferGeometry) => mergeGeometries(Array.from({ length: count }, (_, i) => make((i / count) * Math.PI * 2)))!;
  // From the front: rim, stepped barrel, window, gear, fins, waist, clamps, gear, cap, tail.
  add(ring(160, 190, 14), metal, 14);
  add(ring(151, 160, 24), metal, 4);
  add(ring(146, 151, 30, 0, Math.PI * 2, 0), metal, -4);
  const window_ = add(new THREE.CylinderGeometry(147, 147, 4, 72).rotateX(Math.PI / 2).toNonIndexed(), darker, -20);
  add(gear(120, 194, 48, 16), metal, -36, 0.1);
  for (let i = 0; i < 7; i++) add(ring(110, 180 - i * 7, 4, 0, Math.PI * 2, 0.5), metal, -52 - i * 8);
  add(ring(80, 104, 44), metal, -126);
  add(round(18, (a) => ring(106, 132, 30, a, a + 0.24)), metal, -126, -0.12);
  add(gear(70, 164, 30, 20), metal, -156, -0.2);
  add(ring(96, 150, 8), metal, -174);
  const cap = add(ring(48, 138, 14), metal, -190, 0.08);
  add(round(12, (a) => new THREE.CylinderGeometry(6, 6, 7, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * 118, Math.sin(a) * 118, -11).toNonIndexed()), metal, 0, 0, cap);
  add(ring(30, 74, 34), metal, -214);
  add(ring(18, 52, 26), metal, -240);

  // A light that sweeps the words.
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(284, 1.1), new THREE.MeshBasicMaterial({ color: LIGHT, transparent: true }));
  body.add(scan);

  // The sheet the confirmed words settle on, with dashed rows for what is still open.
  const sheet = new THREE.Group();
  const outline = (w: number, h: number, dashed: boolean) => {
    const pts = [[-w, -h], [w, -h], [w, h], [-w, h], [-w, -h]].map(([x, y]) => new THREE.Vector3(x / 2, y / 2, 0));
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), dashed ? new THREE.LineDashedMaterial({ color: LIGHT, dashSize: 6, gapSize: 5, transparent: true }) : new THREE.LineBasicMaterial({ color: 0x8b877f, transparent: true }));
    return dashed ? l.computeLineDistances() : l;
  };
  sheet.add(outline(296, 330, false));
  [96, 132, 74].forEach((w, i) => {
    const o = outline(w, 17, true);
    o.position.set(-122 + w / 2, -52 - i * 30, 2);
    sheet.add(o);
  });
  body.add(sheet);

  // Guesses: hollow, dashed in spirit, and always outside.
  const wire = new THREE.LineBasicMaterial({ color: 0xc9c5bc, transparent: true });
  const orbs = GUESSES.map((text, i) => {
    const node = new THREE.Group();
    const ball = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(i % 3 ? 10 : 13, 0)), wire);
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 72;
    const g = c.getContext("2d")!;
    g.font = `600 44px ${sans}`;
    g.fillStyle = "#f6f4f0";
    g.textAlign = "center";
    g.fillText(text, 320, 50);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
    label.scale.set(178, 20, 1);
    label.position.y = -27;
    label.renderOrder = 10; // names stay readable in front of the machine
    node.add(ball, label);
    body.add(node);
    return { node, ball, label };
  });

  // ---------- Word plates ----------
  type Live = Plate & { node: THREE.Group; face: THREE.MeshBasicMaterial; side: THREE.ShaderMaterial; lag: number; born: number; order: number; lift: number };
  // Two sets stay ready: the example, and the visitor's own words. Scrolling between them only swaps which is shown.
  type Words = { message: string; plates: Live[]; group: THREE.Group; texture: THREE.CanvasTexture };
  let example: Words | null = null, own: Words | null = null;
  let plates: Live[] = [];
  function setMessage(message: string) {
    const text = message.trim() ? message : "";
    const kept = text ? own : example;
    const next = kept?.message === text ? kept : build(text, kept?.plates ?? []);
    if (kept && kept !== next) {
      for (const p of kept.plates) {
        p.node.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        p.face.dispose();
        p.side.dispose();
      }
      kept.texture.dispose();
      body.remove(kept.group);
    }
    if (text) own = next;
    else example = next;
    if (example) example.group.visible = !text;
    if (own) own.group.visible = !!text;
    plates = next.plates;
    dirty = true;
  }
  function build(message: string, before: Live[]): Words {
    const words = new THREE.Group();
    body.add(words);
    const c = document.createElement("canvas");
    const SIZE = 280, K = 9;
    c.width = c.height = SIZE * K;
    const g = c.getContext("2d")!;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `700 ${11.2 * K}px ${serif}`;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const made = layout(message).map((p, i, all) => {
      const H = 14, X = (p.x + SIZE / 2) * K, Y = (SIZE / 2 - p.y) * K, W = p.w * K, T = H * K;
      g.save();
      g.beginPath();
      g.rect(X - W / 2, Y - T / 2, W, T);
      g.clip();
      g.fillStyle = p.kind === "yes" ? "#ffde3b" : p.kind === "maybe" ? "#4a211a" : "#2b2a28";
      g.fillRect(X - W / 2, Y - T / 2, W, T);
      if (p.kind === "maybe") {
        g.strokeStyle = "#8a3c2b";
        g.lineWidth = 2.2 * K;
        for (let s = -T; s < W + T; s += 6 * K) {
          g.beginPath();
          g.moveTo(X - W / 2 + s, Y + T / 2);
          g.lineTo(X - W / 2 + s + T, Y - T / 2);
          g.stroke();
        }
      }
      g.fillStyle = p.kind === "yes" ? "#151514" : "#f6f4f0";
      g.fillText(p.text, X, Y + 0.6 * K, W - 3 * K);
      g.restore();
      const shape = rounded(p.w, H, 1.8);
      const plane = new THREE.ShapeGeometry(shape, 4);
      const uv = plane.attributes.uv as THREE.BufferAttribute, at = plane.attributes.position;
      for (let v = 0; v < uv.count; v++) uv.setXY(v, (X + at.getX(v) * K) / c.width, 1 - (Y - at.getY(v) * K) / c.height);
      const face = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
      const side = p.kind === "yes" ? ink(0x8a7410, 0xc7a71c, 0xfff0a0) : p.kind === "maybe" ? ink(0x2a1410, 0x7a3425, CORAL) : ink(0x0e0e0d, 0x3a3936, 0x77736c);
      const node = new THREE.Group();
      node.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 6, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -6), side), new THREE.Mesh(plane.translate(0, 0, 0.15), face));
      words.add(node);
      return { ...p, node, face, side, lag: ((i * 37) % 100) / 100, order: i / all.length, lift: 0,
        born: before[i]?.text === p.text ? before[i].born : performance.now() + (before.length ? 0 : -1e6) };
    });
    renderer.initTexture(tex);
    return { message, plates: made, group: words, texture: tex };
  }

  // ---------- Poses ----------
  // The scroll story, measured in hundredths of a screen: glide to a scene, hold while it is read, glide on.
  const story: Pose = { ...START };
  const line = createTimeline({ autoplay: false, defaults: { duration: 150, ease: "inOut(2.4)" } })
    .add(story, { apart: 1, rx: 0.4, ry: -0.98, zoom: 0.66, guess: 0.12, glow: 0.8, duration: 130 }, 0)
    .add(story, { apart: 0.5, sort: 1, rx: 0.18, ry: -0.66, zoom: 0.98, guess: 0 }, 170)
    .add(story, { apart: 0, sort: 0, rx: 0.1, ry: 0.28, zoom: 0.65, guess: 1, glow: 0.6 }, 370)
    .add(story, { brief: 1, rx: 0, ry: 0.16, zoom: 1.02, guess: 0, glow: 0 }, 570)
    .add({ end: 0 }, { end: 1, duration: 80 }, 720);
  const intro = { t: still ? 0 : 1 };
  const exit = { t: 0 };
  const now: Pose = { ...START };
  const speed = Object.fromEntries(Object.keys(START).map((k) => [k, 0])) as Pose;
  let progress: Progress | null = null;
  let scroll = 0, shiftX = 0, shiftY = 0, scale = 1, turn = 0, phone = false, dirty = true, frame = 0, last = performance.now();
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };

  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const smooth = (n: number) => n * n * (3 - 2 * n);

  function draw(time: number) {
    const dt = Math.min(0.05, (time - last) / 1000);
    last = time;
    line.seek(scroll * 800);
    const done = progress ? Object.values(progress).filter((s) => s === "done").length : 0;
    const goal: Pose = progress ? { ...START, apart: 0.3 + 0.09 * done, guess: progress.guess === "done" ? 0.85 : 0.1, rx: 0.3, ry: -0.75 + Math.sin(time / 1700) * 0.28, zoom: 0.84 } : story;
    const ease = still ? 1 : 1 - Math.exp(-dt * 7);
    // A spring that never overshoots: it speeds up and slows down, so wheel clicks and new goals never show as jolts.
    const pull = progress ? 4.5 : 9, decay = Math.exp(-pull * dt);
    for (const k of Object.keys(now) as (keyof Pose)[]) {
      const gap = now[k] - goal[k], push = (speed[k] + pull * gap) * dt;
      now[k] = still ? goal[k] : goal[k] + (gap + push) * decay;
      speed[k] = still ? 0 : (speed[k] - pull * push) * decay;
    }
    pointer.sx = mix(pointer.sx, pointer.x, ease * 0.6);
    pointer.sy = mix(pointer.sy, pointer.y, ease * 0.6);
    if (!still) turn += dt * (progress ? 3.4 : 1.1);
    const t = still ? 0 : time / 1000;

    const apart = now.apart + intro.t * 0.75 + exit.t * 3;
    const calm = 1 - now.brief;
    body.position.z = (40 + apart * 215) * (1 - Math.max(now.sort * 0.4, now.brief));
    pivot.rotation.set(now.rx + pointer.sy * 0.1 * calm - intro.t * 0.35, now.ry + pointer.sx * 0.22 * calm - intro.t * 0.5 + (still ? 0 : Math.sin(t * 0.45) * 0.045 * calm), 0);
    camera.position.z = 1080 / (scale * now.zoom * (phone ? 1 - 0.16 * Math.min(1, apart) : 1) * (1 - intro.t * 0.3) * (1 + exit.t * 2.2));
    canvas.style.opacity = String((1 - intro.t ** 2) * (1 - exit.t ** 2));

    // In the last scene the casing falls away behind the brief.
    const casing = 1 - smooth(clamp(now.brief * 1.6));
    for (const p of parts) {
      p.node.position.z = p.depth * (1 + apart * 2.1) - now.brief * 900 + apart * 60;
      p.node.rotation.z = turn * p.spin * 3 + (p.spin ? apart * p.spin * 6 : 0);
      p.node.visible = casing > 0.01;
    }
    metal.uniforms.fade.value = darker.uniforms.fade.value = casing;
    // Seen from the front the window must not hide words that have moved behind it.
    window_.visible = casing > 0.01 && now.sort < 0.3;
    edge.opacity = casing;
    (tickMesh.material as THREE.MeshBasicMaterial).opacity = casing;
    for (let i = 0; i < 180; i++) tickMesh.setColorAt(i, tint.setScalar(0.13 + 0.62 * Math.max(0, Math.sin((i / 180) * Math.PI * 4 - t * 1.5)) ** 6));
    tickMesh.instanceColor!.needsUpdate = true;

    segments.forEach((seg, i) => {
      const s = progress ? progress[STEPS[i]] : undefined;
      const [color, power] = progress
        ? s === "done" ? [YELLOW, 0.9] : s === "running" ? [CORAL, 0.6 + 0.4 * Math.sin(time / 260)] : s === "failed" ? [CORAL, 0.4] : [GREY, 0]
        : [[YELLOW, CORAL, YELLOW, CORAL, YELLOW, LIGHT][i], (0.62 + 0.38 * Math.max(0, Math.sin(t * 0.9 - i * 1.05))) * now.glow];
      seg.power = mix(seg.power, power, ease);
      seg.mat.color.lerp(tint.set(color).lerp(back, progress ? 0 : 0.45 * (1 - power)), ease);
      seg.glow.uniforms.color.value.copy(seg.mat.color);
      seg.glow.uniforms.power.value = seg.power * casing;
      seg.mat.opacity = casing;
    });

    // The scanning light runs behind the words and each row rises as it passes. So do words near the pointer.
    const sweep = still ? 0.5 : (t * (progress ? 0.42 : 0.17)) % 1;
    const scanY = 136 - sweep * 272;
    const px = (pointer.sx - shiftX * 2) * 260, py = -pointer.sy * 190;
    for (const p of plates) {
      const sorted = smooth(clamp(now.sort * 1.35 - p.lag * 0.35));
      const settled = p.line >= 0 ? smooth(clamp(now.brief * 1.5 - p.lag * 0.5)) : 0;
      const layer = p.kind === "yes" ? 150 : p.kind === "maybe" ? 10 : -130;
      const wave = still ? 0 : Math.sin(t * 1.3 + p.x * 0.02 - p.y * 0.035) * 1.5 * calm;
      const near = still ? 0 : (9 * Math.exp(-(((p.y - scanY) / 15) ** 2)) + (phone || progress ? 0 : 16 * Math.exp(-((p.x - px) ** 2 + (p.y - py) ** 2) / 1500))) * calm * (1 - now.sort);
      p.lift = mix(p.lift, near, ease);
      const grown = still ? 1 : 1 - (1 - clamp((time - p.born) / 420)) ** 4;
      const land = smooth(clamp(intro.t * 1.9 - (1 - p.order) * 0.9)); // the words arrive in reading order
      const burst = land * 240 + exit.t * (60 + p.lag * 420);
      const z = 6 + apart * 30 + wave + p.lift + sorted * layer + burst;
      const spread = 1 + exit.t * (0.15 + p.lag * 0.5);
      const arcing = Math.sin(settled * Math.PI) * 90;
      p.node.position.set(mix(p.x * spread, -122 + p.indent, settled), mix(p.y * spread, 124 - p.line * 25, settled), mix(z, 8, settled) + arcing);
      p.node.scale.set(grown, grown, 1);
      p.node.rotation.set(exit.t * (p.lag - 0.5) * 1.6 - land * 0.9, exit.t * (0.5 - p.lag) * 2 + Math.sin(settled * Math.PI) * 0.7, 0);
      const fade = p.line >= 0 ? 1 : clamp(1 - now.brief * 2.4);
      // Words that are neither confirmed nor unclear step back while the message is sorted.
      p.face.opacity = p.side.uniforms.fade.value = fade * (1 - land) * (p.kind ? 1 : 1 - sorted * 0.72);
      p.node.visible = fade > 0.01;
    }

    const y = scanY;
    const lit = Math.sin(sweep * Math.PI) * calm * (1 - now.sort) * (1 - intro.t);
    scan.position.set(0, y, -10 + apart * 10);
    scan.scale.x = Math.sqrt(Math.max(0, 1 - (y / 138) ** 2));
    scan.material.opacity = lit * 0.8;

    sheet.visible = now.brief > 0.02;
    sheet.position.z = mix(-160, 0, now.brief);
    sheet.children.forEach((o) => (((o as THREE.Line).material as THREE.Material).opacity = clamp(now.brief * 1.8 - 0.8)));

    const out = now.guess;
    wire.opacity = clamp(out * 3) * (1 - intro.t);
    orbs.forEach(({ node, ball, label }, i) => {
      const a = (i / orbs.length) * Math.PI * 2 + t * 0.09;
      const r = mix(40, 268, smooth(clamp(out * 1.15))) + (exit.t + intro.t) * 260;
      node.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.9, 62 + Math.sin(a * 2 + t * 0.6) * 22);
      node.visible = out > 0.03;
      label.scale.set(phone ? 214 : 178, phone ? 24 : 20, 1);
      ball.rotation.set(t * 0.4 + i, t * 0.5, 0);
      ball.scale.setScalar(0.35 + 0.65 * clamp(out * 1.6));
      label.material.opacity = clamp((out - 0.86) * 8);
    });

    // Slide the picture, not the model, so perspective stays true wherever it sits on the page.
    const { width, height } = size;
    // On a phone it peeks up from below the form, then rises as you scroll.
    if (phone) shiftY = mix(shiftY, progress ? -0.43 : mix(-0.6, -0.2, clamp(scroll * 9)), ease);
    camera.setViewOffset(width, height, -shiftX * width, shiftY * height, width, height);
    renderer.render(scene, camera);
  }
  const tint = new THREE.Color(), back = new THREE.Color(NIGHT);
  const size = { width: 1, height: 1 };
  function resize() {
    phone = innerWidth <= 1000;
    size.width = canvas.clientWidth;
    size.height = canvas.clientHeight;
    renderer.setSize(size.width, size.height, false);
    camera.aspect = size.width / size.height;
    shiftX = phone ? 0 : 0.235;
    shiftY = phone ? -0.6 : 0;
    scale = phone ? Math.min(0.62, (size.width / size.height) * 1.02) : Math.min(1, (size.width / size.height) * 0.62);
    dirty = true;
  }
  // Sharp by default. If this device cannot keep up, give up some sharpness before giving up smoothness.
  let slow = 0;
  function loop(time: number) {
    slow = Math.max(0, slow + (time - last > 24 ? 1 : -0.5));
    if (slow > 24 && renderer.getPixelRatio() > 1) {
      renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() * 0.75));
      resize();
      slow = 0;
    }
    if (!still || dirty) draw(time);
    dirty = false;
    frame = requestAnimationFrame(loop);
  }
  const move = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
  };
  addEventListener("resize", resize);
  if (!still) addEventListener("pointermove", move, { passive: true });
  resize();
  setMessage("");
  draw(performance.now()); // the slow first frame happens before anything moves
  if (!still) animate(intro, { t: 0, duration: 2400, delay: 80, ease: "out(4)" });
  frame = requestAnimationFrame(loop);

  return {
    setMessage,
    setScroll(p: number) { scroll = clamp(p); dirty = true; },
    setProgress(p: Progress | null) { progress = p; exit.t = 0; dirty = true; },
    /** The check is done: the machine bursts towards the viewer and clears the way for the result. */
    burst: () => { if (!still) animate(exit, { t: 1, duration: 800, ease: "inCubic" }); },
    destroy() {
      cancelAnimationFrame(frame);
      removeEventListener("resize", resize);
      removeEventListener("pointermove", move);
      line.revert();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        for (const x of [m.material].flat()) x?.dispose?.();
      });
      renderer.dispose();
    },
  };
}
