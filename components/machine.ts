// The 3D machine. Its plates carry the client's words. It is our own model, built from simple shapes here.
// three.js draws it, anime.js times it. Loaded only after the form is ready, so it never delays the page.
import { animate, createTimeline } from "animejs";
import * as THREE from "three";
import { BAKERY } from "../lib/example.ts";
import { STEPS } from "../lib/schema.ts";
import { findQuote, findVague } from "../lib/text.ts";
import type { Progress } from "./App.tsx";

const YELLOW = 0xffde3b, CORAL = 0xff6a4d, LIGHT = 0xf6f4f0;
const SAID = ["website for my bakery", "our menu", "a contact form", "tell our family story", "No online payments for now", "I’ll send the photos"];
const UNCLEAR = ["clean, modern", "Just one page", "The About page", "maybe through WhatsApp", "before we open next month", "simple", "affordable"];
const GUESSES = ["Five separate pages", "Cart with order tracking", "Client writes the menu text", "Admin panel", "Delivery in two weeks", "Two rounds of changes", "Hosting included", "Messages by email"];

// ---------- Laying the words out in the round window ----------
type Plate = { text: string; x: number; y: number; w: number; kind: "yes" | "maybe" | ""; line: number; indent: number };
const ROWS = 13, STEP = 17;
function layout(message: string): Plate[] {
  const own = message.trim().length > 0;
  const text = own ? message : BAKERY;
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
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: full ? 96 : 24 }).translate(0, 0, -depth / 2);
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

// ---------- The pose. Everything that moves is one of these numbers. ----------
const START = { apart: 0, sort: 0, guess: 0.45, brief: 0, rx: 0.16, ry: -0.5, zoom: 1, glow: 1 };
type Pose = typeof START;

export type Machine = ReturnType<typeof createMachine>;
export function createMachine(canvas: HTMLCanvasElement, serif: string, sans: string, still: boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 50, 6000);
  // The pivot turns; the body slides inside it, so the machine turns about its middle even when apart.
  const pivot = new THREE.Group(), body = new THREE.Group();
  pivot.add(body);
  scene.add(pivot);
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x2a221c, 1.7));
  const light = (color: number, power: number, x: number, y: number, z: number) => {
    const l = new THREE.DirectionalLight(color, power);
    l.position.set(x, y, z);
    scene.add(l);
  };
  light(0xffe9d2, 3.4, -500, 600, 500);
  light(0xffb18f, 3.2, 700, 250, -350);
  light(0xffde3b, 0.9, 0, -600, 300);
  light(0xfff4e6, 1.5, -900, 100, 900);

  const metal = new THREE.MeshStandardMaterial({ color: 0x3d3b38, roughness: 0.42, metalness: 0.35, transparent: true });
  const darker = new THREE.MeshStandardMaterial({ color: 0x232120, roughness: 0.55, metalness: 0.3, transparent: true });
  const edge = new THREE.LineBasicMaterial({ color: 0x77736c, transparent: true, opacity: 0.55 });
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
    const mat = new THREE.MeshStandardMaterial({ color: 0x3a3936, emissive: 0x000000, roughness: 0.35, transparent: true });
    const top = Math.PI / 2 - (i * Math.PI) / 3; // clockwise from the top
    add(ring(177, 190, 15, top - Math.PI / 3 + 0.045, top - 0.045), mat, 0, 0, bezel);
    return mat;
  });
  body.add(bezel);
  parts.push({ node: bezel, depth: 34, spin: 0 });

  const ticks = new THREE.Group();
  const tickMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 9, 3), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }), 120);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 120; i++) tickMesh.setMatrixAt(i, m4.makeRotationZ((i / 120) * Math.PI * 2).multiply(new THREE.Matrix4().makeTranslation(0, i % 10 ? 164 : 161, 0).multiply(new THREE.Matrix4().makeScale(1, i % 10 ? 1 : 1.7, 1))));
  ticks.add(tickMesh);
  body.add(ticks);
  parts.push({ node: ticks, depth: 26, spin: 0.05 });

  add(ring(147, 174, 18), metal, 12);
  const window_ = add(new THREE.CylinderGeometry(147, 147, 5, 96).rotateX(Math.PI / 2), darker, -12);
  add(gear(120, 188, 40, 20), metal, -34, 0.12);
  for (let i = 0; i < 5; i++) add(ring(128, 178 - i * 3, 5, 0, Math.PI * 2, 0.6), i % 2 ? metal : darker, -58 - i * 11);
  add(gear(70, 158, 24, 22), metal, -122, -0.2);
  const cap = add(ring(48, 138, 16), darker, -148, 0.08);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bolt = new THREE.CylinderGeometry(8, 8, 8, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * 108, Math.sin(a) * 108, -12);
    cap.add(new THREE.Mesh(bolt, metal), new THREE.LineSegments(new THREE.EdgesGeometry(bolt, 28), edge));
  }
  add(new THREE.CylinderGeometry(46, 60, 46, 48).rotateX(Math.PI / 2), metal, -180);

  // A light that sweeps the words.
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(276, 1.6), new THREE.MeshBasicMaterial({ color: LIGHT, transparent: true }));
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
    const ball = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(i % 3 ? 11 : 15, 1)), wire);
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
  type Live = Plate & { node: THREE.Group; face: THREE.MeshBasicMaterial; side: THREE.MeshStandardMaterial; lag: number };
  let plates: Live[] = [];
  let texture: THREE.CanvasTexture | null = null;
  const words = new THREE.Group();
  body.add(words);
  function setMessage(message: string) {
    for (const p of plates) {
      p.node.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      p.face.dispose();
      p.side.dispose();
    }
    words.clear();
    texture?.dispose();
    const c = document.createElement("canvas");
    const SIZE = 280, K = 7;
    c.width = c.height = SIZE * K;
    const g = c.getContext("2d")!;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `700 ${11.2 * K}px ${serif}`;
    const tex = (texture = new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    plates = layout(message).map((p, i) => {
      const H = 14, X = (p.x + SIZE / 2) * K, Y = (SIZE / 2 - p.y) * K, W = p.w * K, T = H * K;
      g.save();
      g.beginPath();
      g.rect(X - W / 2, Y - T / 2, W, T);
      g.clip();
      g.fillStyle = p.kind === "yes" ? "#ffde3b" : p.kind === "maybe" ? "#5c2a20" : "#3b3a37";
      g.fillRect(X - W / 2, Y - T / 2, W, T);
      if (p.kind === "maybe") {
        g.strokeStyle = "#a04a36";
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
      const plane = new THREE.PlaneGeometry(p.w, H).translate(0, 0, 4.1);
      const uv = plane.attributes.uv as THREE.BufferAttribute;
      for (let v = 0; v < 4; v++) uv.setXY(v, (X + (uv.getX(v) - 0.5) * W) / c.width, 1 - (Y - (uv.getY(v) - 0.5) * T) / c.height);
      const face = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
      const side = new THREE.MeshStandardMaterial({ color: p.kind === "yes" ? 0xb89a10 : p.kind === "maybe" ? 0x8a3f2d : 0x2c2b29, roughness: 0.5, transparent: true });
      const node = new THREE.Group();
      node.add(new THREE.Mesh(new THREE.BoxGeometry(p.w, H, 8), side), new THREE.Mesh(plane, face));
      words.add(node);
      return { ...p, node, face, side, lag: ((i * 37) % 100) / 100 };
    });
    tex.needsUpdate = true;
    dirty = true;
  }

  // ---------- Poses ----------
  // The scroll story: one second of timeline for each screen of the page.
  const story: Pose = { ...START };
  const line = createTimeline({ autoplay: false, defaults: { duration: 1000, ease: "inOutSine" } })
    .add(story, { apart: 1, rx: 0.42, ry: -0.98, zoom: 0.68, guess: 0.2, glow: 0.8 }, 0)
    .add(story, { apart: 0.5, sort: 1, rx: 0.2, ry: -0.72, zoom: 0.98, guess: 0 }, 1000)
    .add(story, { apart: 0, sort: 0, rx: 0.12, ry: 0.3, zoom: 0.69, guess: 1, glow: 0.5 }, 2000)
    .add(story, { brief: 1, rx: 0, ry: 0.16, zoom: 1.02, guess: 0, glow: 0 }, 3000);
  const intro = { t: still ? 0 : 1 };
  const exit = { t: 0 };
  const now: Pose = { ...START };
  let progress: Progress | null = null;
  let scroll = 0, shiftX = 0, shiftY = 0, scale = 1, turn = 0, phone = false, dirty = true, frame = 0, last = performance.now();
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  if (!still) animate(intro, { t: 0, duration: 2600, ease: "outExpo" });

  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const smooth = (n: number) => n * n * (3 - 2 * n);

  function draw(time: number) {
    const dt = Math.min(0.05, (time - last) / 1000);
    last = time;
    line.seek(scroll * 4000);
    const done = progress ? Object.values(progress).filter((s) => s === "done").length : 0;
    const goal: Pose = progress ? { ...START, apart: 0.3 + 0.09 * done, guess: progress.guess === "done" ? 0.85 : 0.1, rx: 0.3, ry: -0.75 + Math.sin(time / 1700) * 0.28, zoom: 0.84 } : story;
    const ease = still ? 1 : 1 - Math.exp(-dt * 7);
    for (const k of Object.keys(now) as (keyof Pose)[]) now[k] = mix(now[k], goal[k], ease);
    pointer.sx = mix(pointer.sx, pointer.x, ease * 0.6);
    pointer.sy = mix(pointer.sy, pointer.y, ease * 0.6);
    if (!still) turn += dt * (progress ? 5 : 1.6);
    const t = still ? 0 : time / 1000;

    const apart = now.apart + intro.t * 2.6 + exit.t * 3;
    const calm = 1 - now.brief;
    body.position.z = (30 + apart * 190) * (1 - Math.max(now.sort * 0.4, now.brief));
    pivot.rotation.set(now.rx + pointer.sy * 0.1 * calm - intro.t * 0.7, now.ry + pointer.sx * 0.22 * calm - intro.t * 2.1, intro.t * 0.9);
    camera.position.z = 1080 / (scale * now.zoom * (phone ? 1 - 0.16 * Math.min(1, apart) : 1) * (1 + exit.t * 2.2));
    canvas.style.opacity = String((1 - intro.t ** 3) * (1 - exit.t ** 2));

    // In the last scene the casing falls away behind the brief.
    const casing = 1 - smooth(clamp(now.brief * 1.6));
    for (const p of parts) {
      p.node.position.z = p.depth * (1 + apart * 2.1) - now.brief * 900 + apart * 60;
      p.node.rotation.z = turn * p.spin * 3 + (p.spin ? apart * p.spin * 6 : 0);
      p.node.visible = casing > 0.01;
    }
    metal.opacity = darker.opacity = casing;
    // Seen from the front the window must not hide words that have moved behind it.
    window_.visible = casing > 0.01 && now.sort < 0.3;
    edge.opacity = 0.55 * casing;
    (tickMesh.material as THREE.MeshBasicMaterial).opacity = casing;
    for (let i = 0; i < 120; i++) tickMesh.setColorAt(i, tint.setScalar(0.22 + 0.7 * Math.max(0, Math.sin((i / 120) * Math.PI * 6 - t * 2.4)) ** 3));
    tickMesh.instanceColor!.needsUpdate = true;

    segments.forEach((mat, i) => {
      const s = progress ? progress[STEPS[i]] : undefined;
      const [color, power] = progress
        ? s === "done" ? [YELLOW, 0.95] : s === "running" ? [CORAL, 0.55 + 0.4 * Math.sin(time / 130)] : s === "failed" ? [CORAL, 0.5] : [0x3a3936, 0]
        : [[YELLOW, CORAL, YELLOW, CORAL, YELLOW, LIGHT][i], (0.5 + 0.45 * Math.max(0, Math.sin(t * 1.3 - i * 1.05))) * now.glow];
      mat.color.lerp(tint.set(color).multiplyScalar(power ? 0.62 : 1), ease); // leaves room for the lights, so yellow stays yellow
      mat.emissive.copy(mat.color);
      mat.emissiveIntensity = mix(mat.emissiveIntensity, power * 0.22, ease);
      mat.opacity = casing;
    });

    for (const p of plates) {
      const sorted = smooth(clamp(now.sort * 1.35 - p.lag * 0.35));
      const settled = p.line >= 0 ? smooth(clamp(now.brief * 1.5 - p.lag * 0.5)) : 0;
      const layer = p.kind === "yes" ? 150 : p.kind === "maybe" ? 10 : -130;
      const wave = still ? 0 : Math.sin(t * 2.1 + p.x * 0.03 - p.y * 0.05) * 2.2 * calm;
      const burst = (intro.t + exit.t) * (120 + p.lag * 700);
      const z = 6 + apart * 30 + wave + sorted * layer + burst;
      const spread = 1 + (intro.t + exit.t) * (0.4 + p.lag);
      const arcing = Math.sin(settled * Math.PI) * 90;
      p.node.position.set(mix(p.x * spread, -122 + p.indent, settled), mix(p.y * spread, 124 - p.line * 25, settled), mix(z, 8, settled) + arcing);
      p.node.rotation.set((intro.t + exit.t) * (p.lag - 0.5) * 5, (intro.t + exit.t) * (0.5 - p.lag) * 6 + Math.sin(settled * Math.PI) * 0.7, 0);
      const fade = p.line >= 0 ? 1 : clamp(1 - now.brief * 2.4);
      // Words that are neither confirmed nor unclear step back while the message is sorted.
      p.face.opacity = p.side.opacity = fade * (p.kind ? 1 : 1 - sorted * 0.72);
      p.node.visible = fade > 0.01;
    }

    const sweep = still ? 0.5 : (t * (progress ? 0.75 : 0.32)) % 1;
    const y = 122 - sweep * 244;
    const lit = Math.sin(sweep * Math.PI) * calm * (1 - now.sort) * (1 - intro.t);
    scan.position.set(0, y, 17 + apart * 30);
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
      node.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.9, 30 + Math.sin(a * 2 + t * 0.6) * 34);
      node.visible = out > 0.03;
      label.scale.set(phone ? 214 : 178, phone ? 24 : 20, 1);
      ball.rotation.set(t * 0.4 + i, t * 0.5, 0);
      ball.scale.setScalar(0.35 + 0.65 * clamp(out * 1.6));
      label.material.opacity = clamp((out - 0.86) * 8);
    });

    // Slide the picture, not the model, so perspective stays true wherever it sits on the page.
    const { width, height } = size;
    // On a phone it peeks up from below the form, then rises as you scroll.
    if (phone) shiftY = mix(shiftY, progress ? -0.43 : mix(-0.6, -0.2, clamp(scroll * 5)), ease);
    camera.setViewOffset(width, height, -shiftX * width, shiftY * height, width, height);
    renderer.render(scene, camera);
  }
  const tint = new THREE.Color();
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
  function loop(time: number) {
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
