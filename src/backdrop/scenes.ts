/** One idea per heading. Everything is drawn from scratch each frame; positions come from fixed seeds. */
import { mix, pick, rng, smoothstep } from '../lib/math';
import { circle, type Scene } from './engine';

const TAU = Math.PI * 2;
const MONO = 'ui-monospace, "SF Mono", Menlo, monospace';

/** Product: the woven security lines printed on passports. */
const guilloche: Scene = (w, h) => ({ t, x, stroke }) => {
  for (const family of [0, 1]) {
    const p = new Path2D();
    for (let i = 0; i < 15; i++) {
      const phase = (i / 15) * TAU;
      for (let px = 0; px <= w + 10; px += 10) {
        const pull = Math.exp(-(((px - x) / 260) ** 2)) * 34;
        const swell = h * 0.2 * (0.55 + 0.45 * Math.sin(px / 210 + family * 2 + t * 0.12));
        const y = h * 0.36 + Math.sin(px / (family ? 118 : 164) + phase + t * (family ? -0.16 : 0.2)) * (swell + pull) + Math.sin(px / 47 + phase * 2) * 7;
        if (px) p.lineTo(px, y);
        else p.moveTo(px, y);
      }
    }
    stroke(p, 0.9);
  }
};

/** Infrastructure: circuit traces with packets leaving the building. */
const traces: Scene = (w, h) => {
  const r = rng(7), cell = 30, cols = Math.ceil(w / cell), rows = Math.max(4, Math.floor(h / cell));
  const lines = Array.from({ length: Math.round(w / 34) }, () => {
    const pts: [number, number][] = [];
    let x = Math.floor(r() * cols * 0.8), y = Math.floor(r() * rows);
    pts.push([x, y]);
    for (let k = 0; k < 4; k++) {
      x += 2 + Math.floor(r() * 6);
      pts.push([x, y]);
      const turn = (r() < 0.5 ? -1 : 1) * (1 + Math.floor(r() * 2));
      if (y + turn < 0 || y + turn > rows) continue;
      x += Math.abs(turn);
      y += turn;
      pts.push([x, y]);
    }
    const points = pts.map(([a, b]) => [a * cell + 15, b * cell + 15] as const);
    const lengths = points.slice(1).map((q, i) => Math.hypot(q[0] - points[i]![0], q[1] - points[i]![1]));
    return { points, lengths, total: lengths.reduce((a, b) => a + b, 0), speed: 60 + r() * 90, offset: r() * 900 };
  });
  const wires = new Path2D(), pads = new Path2D();
  for (const { points } of lines) {
    points.forEach(([a, b], i) => { if (i) wires.lineTo(a, b); else wires.moveTo(a, b); });
    for (const end of [points[0]!, points.at(-1)!]) circle(pads, end[0], end[1], 3.4);
  }
  return ({ t, stroke, fill, accent }) => {
    stroke(wires);
    fill(pads);
    const packets = new Path2D();
    for (const l of lines) {
      let d = (t * l.speed + l.offset) % (l.total + 260);
      const i = l.lengths.findIndex((s) => (d < s ? true : ((d -= s), false)));
      if (i < 0) continue;
      const a = l.points[i]!, b = l.points[i + 1]!, k = d / l.lengths[i]!;
      packets.rect(mix(a[0], b[0], k) - 2.5, mix(a[1], b[1], k) - 2.5, 5, 5);
    }
    accent(packets, 0.9);
  };
};

/** Developers: a field of code characters that wakes up around the pointer. */
const glyphs: Scene = (w, h, g) => {
  const r = rng(21), dx = 26, dy = 24, set = [...'{}[]();<>=/01#&*$'];
  const cells = Array.from({ length: Math.ceil(w / dx) * Math.ceil(h / dy) }, (_, i) => ({
    x: (i % Math.ceil(w / dx)) * dx + 13, y: Math.floor(i / Math.ceil(w / dx)) * dy + 14, offset: Math.floor(r() * 97), pace: 0.15 + r() * 0.5,
  }));
  return ({ t, near, ink }) => {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `13px ${MONO}`;
    g.fillStyle = ink;
    const lit: { c: (typeof cells)[number]; k: number; ch: string }[] = [];
    for (const c of cells) {
      const k = near(c.x, c.y, 200), ch = set[(c.offset + Math.floor(t * (c.pace + k * 9))) % set.length]!;
      if (k > 0.03) lit.push({ c, k, ch });
      else g.fillText(ch, c.x, c.y);
    }
    for (const { c, k, ch } of lit) {
      g.font = `${13 + k * 9}px ${MONO}`;
      g.fillStyle = ink;
      g.fillText(ch, c.x, c.y);
      g.fillStyle = `rgb(255 90 31 / ${k})`;
      g.fillText(ch, c.x, c.y);
    }
  };
};

/** Pricing and investors: a dotted chart that only ever goes up. */
const bars: Scene = (w, h) => ({ t, x, fill, accent }) => {
  const step = 15, body = new Path2D(), tops = new Path2D(), base = h * 0.92;
  for (let px = step / 2; px < w; px += step) {
    const trend = 0.12 + 0.62 * (px / w) ** 1.6;
    const noise = 0.09 * Math.sin(px / 37 + t * 0.7) + 0.06 * Math.sin(px / 13 - t * 0.9);
    const lift = 0.24 * Math.exp(-(((px - x) / 110) ** 2));
    const dots = Math.max(1, Math.round(((trend + noise + lift) * base) / step));
    for (let i = 0; i < dots; i++) (i === dots - 1 ? tops : body).rect(px - 2, base - i * step, 4, 4);
  }
  fill(body);
  accent(tops, 0.75);
};

/** Trust: a perfect shield of cells, until you touch it. */
const hex: Scene = (w, h) => {
  const R = 30, dx = R * Math.sqrt(3), dy = R * 1.5, r = rng(3);
  const cells: { x: number; y: number; spin: number; fall: number; leak: number }[] = [];
  for (let j = 0; j * dy < h + R; j++) for (let i = 0; i * dx < w + dx; i++) cells.push({ x: i * dx + (j % 2) * (dx / 2), y: j * dy, spin: r() * 2 - 1, fall: 0.4 + r(), leak: r() });
  return ({ t, x, y, near, stroke, accent }) => {
    const mesh = new Path2D(), leaking = new Path2D();
    for (const c of cells) {
      const k = near(c.x, c.y, 190), d = Math.hypot(c.x - x, c.y - y) || 1;
      const cx = c.x + ((c.x - x) / d) * k * 34, cy = c.y + ((c.y - y) / d) * k * 26 + k * k * c.fall * 60;
      const size = (R - 2) * (1 - k * 0.45), turn = Math.PI / 6 + c.spin * k * 1.8;
      const path = c.leak > 0.965 && Math.sin(t * 1.4 + c.leak * 900) > 0 ? leaking : mesh;
      for (let s = 0; s <= 6; s++) {
        const a = turn + (s / 6) * TAU;
        if (s) path.lineTo(cx + Math.cos(a) * size, cy + Math.sin(a) * size);
        else path.moveTo(cx + Math.cos(a) * size, cy + Math.sin(a) * size);
      }
    }
    stroke(mesh);
    accent(leaking, 0.16);
    accent(leaking, 0.7, true);
  };
};

/** Lookup: a radar that finds people. */
const radar: Scene = (w, h, g) => {
  const r = rng(12), cx = w / 2, cy = h * 0.44, reach = Math.hypot(w / 2, h / 2);
  const blips = Array.from({ length: 26 }, () => {
    const a = r() * TAU, d = (0.3 + 0.68 * r()) * reach;
    return { a, x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d };
  }).filter((b) => b.x > 10 && b.x < w - 10 && b.y > 10 && b.y < h - 10);
  return ({ t, x, y, near, stroke, accent }) => {
    const rings = new Path2D();
    for (let d = 90; d < reach; d += 78) circle(rings, cx, cy, d);
    rings.moveTo(0, cy); rings.lineTo(w, cy);
    rings.moveTo(cx, 0); rings.lineTo(cx, h);
    stroke(rings);
    const beam = (t * 0.7) % TAU;
    const sweep = g.createConicGradient(beam, cx, cy);
    sweep.addColorStop(0, 'rgb(255 90 31 / 0)');
    sweep.addColorStop(0.84, 'rgb(255 90 31 / 0)');
    sweep.addColorStop(1, 'rgb(255 90 31 / 0.2)');
    g.fillStyle = sweep;
    g.fillRect(0, 0, w, h);
    let closest = blips[0], best = 130;
    for (const b of blips) {
      const age = (((beam - b.a) % TAU) + TAU) % TAU; // how long ago the beam went past
      const dot = new Path2D();
      circle(dot, b.x, b.y, 3.4);
      accent(dot, Math.max(0.16, 1 - age / 3.4, near(b.x, b.y)));
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < best) { best = d; closest = b; }
    }
    if (closest && best < 130) corners(accent, closest.x, closest.y, 17, 1);
  };
};

function corners(accent: (p: Path2D, alpha?: number, stroke?: boolean) => void, x: number, y: number, r: number, alpha: number): void {
  const p = new Path2D(), arm = r * 0.45;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    p.moveTo(x + sx * r, y + sy * (r - arm));
    p.lineTo(x + sx * r, y + sy * r);
    p.lineTo(x + sx * (r - arm), y + sy * r);
  }
  accent(p, alpha, true);
}

/** Benchmark and our story: a seismograph, with a breach every few seconds. */
const seismo: Scene = (w, h) => ({ t, x, y, stroke }) => {
  const rows = 9;
  for (let i = 0; i < rows; i++) {
    const base = h * (0.08 + (i / rows) * 0.88), p = new Path2D();
    for (let px = 0; px <= w + 5; px += 5) {
      const s = px + t * (34 + i * 3) + i * 517;
      const quake = Math.exp(-((((s % 900) - 450) / 70) ** 2));
      const poke = Math.exp(-(((px - x) / 80) ** 2)) * Math.exp(-(((base - y) / 90) ** 2));
      const py = base + (Math.sin(s * 0.41) * 0.6 + Math.sin(s * 0.93) * 0.4) * (1.6 + quake * 30 + poke * 34);
      if (px) p.lineTo(px, py);
      else p.moveTo(px, py);
    }
    stroke(p, 1.1);
  }
};

/** FAQ and careers: redacted answers. Come closer to read them. */
const redact: Scene = (w, h, g) => {
  const r = rng(40), size = 13, lead = 30;
  const words = ['forever', 'sold', 'your face', 'we lost count', 'no comment', 'legal said no', 'also your address', '312 partners', 'breach #13', 'oops', 'the intern', 'in plain text', 'still looking', 'yes', 'ask Kenji', 'under a desk', 'all of it'] as const;
  g.font = `${size}px ${MONO}`;
  const items: { x: number; y: number; w: number; word: string }[] = [];
  for (let y = 22; y < h; y += lead) {
    for (let x = 14 + r() * 40; x < w;) {
      const word = pick(r, words), width = g.measureText(word).width + 14;
      if (r() < 0.86) items.push({ x, y, w: width, word });
      x += width + 12;
    }
  }
  return ({ near, ink }) => {
    g.font = `${size}px ${MONO}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    for (const it of items) {
      const k = smoothstep(0.12, 0.45, near(it.x + it.w / 2, it.y, 210));
      if (k < 1) {
        g.globalAlpha = 0.62 * (1 - k);
        g.fillStyle = ink;
        g.fillRect(it.x + it.w * k, it.y - 8, it.w * (1 - k), 16);
        g.globalAlpha = 1;
      }
      if (k > 0) {
        g.fillStyle = `rgb(255 90 31 / ${k})`;
        g.fillText(it.word, it.x + 7, it.y + 1);
      }
    }
  };
};

/** Call to action: one very large fingerprint being scanned. */
const print: Scene = (w, h) => ({ t, stroke, accent }) => {
  const cx = w * 0.72, cy = h * 0.62, p = new Path2D();
  for (let i = 1; i < 44; i++) {
    const base = i * 13;
    let open = false;
    for (let s = 0; s <= 90; s++) {
      const a = (s / 90) * TAU;
      const d = base * (1 + 0.16 * Math.sin(a * 2 + 0.7) + 0.05 * Math.sin(a * 3 + i * 0.35)) + 5 * Math.sin(a * 5 + i * 0.8);
      const gap = Math.sin(i * 12.9 + Math.floor(a * 2.4) * 4.1) > 0.8;
      const px = cx + Math.cos(a) * d * 0.86, py = cy + Math.sin(a) * d * 1.12;
      if (gap) { open = false; continue; }
      if (open) p.lineTo(px, py);
      else p.moveTo(px, py);
      open = true;
    }
  }
  stroke(p, 2);
  const y = h * (0.5 + 0.5 * Math.sin(t * 0.8)), line = new Path2D();
  line.rect(0, y, w, 1.5);
  accent(line, 0.4);
};

/** About: hundreds of eyes, all on you. */
const eyes: Scene = (w, h) => {
  const r = rng(9), dx = 84, dy = 58, list: { x: number; y: number; blink: number }[] = [];
  for (let j = 0; j * dy < h + dy; j++) for (let i = 0; i * dx < w + dx; i++) list.push({ x: i * dx + (j % 2) * 42, y: j * dy + 24, blink: r() * 9 });
  return ({ t, x, y, near, stroke, fill, accent }) => {
    const lids = new Path2D(), pupils = new Path2D(), awake = new Path2D();
    for (const e of list) {
      const k = near(e.x, e.y, 240), phase = (t + e.blink) % 9;
      const open = phase < 0.22 ? Math.abs(phase / 0.11 - 1) : 1;
      const a = 21 + k * 6, b = (11 + k * 7) * open;
      lids.moveTo(e.x - a, e.y);
      lids.quadraticCurveTo(e.x, e.y - b * 1.7, e.x + a, e.y);
      lids.quadraticCurveTo(e.x, e.y + b * 1.7, e.x - a, e.y);
      if (open < 0.4) continue;
      const d = Math.hypot(x - e.x, y - e.y) || 1, reach = Math.min(1, d / 60);
      circle(k > 0.12 ? awake : pupils, e.x + ((x - e.x) / d) * 8 * reach, e.y + ((y - e.y) / d) * 3.4 * reach, 4.4 + k * 2.4);
    }
    stroke(lids, 1.2);
    fill(pupils);
    accent(awake, 0.9);
  };
};

/** Team: face detection that has found several faces, including you. */
const boxes: Scene = (w, h, g) => {
  const r = rng(31), list = Array.from({ length: Math.round(w / 90) }, () => ({ x: r() * w, y: r() * h, s: 24 + r() * 46, vx: r() * TAU, vy: r() * TAU, score: 71 + r() * 28 }));
  return ({ t, x, y, near, stroke, accent }) => {
    const frames = new Path2D();
    g.font = `11px ${MONO}`;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    for (const b of list) {
      const px = b.x + Math.sin(t * 0.2 + b.vx) * 46, py = b.y + Math.cos(t * 0.17 + b.vy) * 30, k = near(px, py, 220);
      const arm = b.s * 0.34;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        frames.moveTo(px + sx * b.s, py + sy * (b.s - arm));
        frames.lineTo(px + sx * b.s, py + sy * b.s);
        frames.lineTo(px + sx * (b.s - arm), py + sy * b.s);
      }
      if (k > 0.1) {
        g.fillStyle = `rgb(255 90 31 / ${k})`;
        g.fillText(`${b.score.toFixed(1)}%`, px - b.s, py - b.s - 7);
      }
    }
    stroke(frames, 1.4);
    corners(accent, x, y, 40 + Math.sin(t * 3) * 3, 0.8);
  };
};

/** Offices: the world as we see it, with nine data regions. */
const globe: Scene = (w, h) => {
  const n = 760, golden = Math.PI * (3 - Math.sqrt(5)), R = Math.min(300, h * 0.46, w * 0.42), cx = w > 900 ? w * 0.76 : w * 0.7, cy = h * 0.46;
  const dots = Array.from({ length: n }, (_, i) => ({ y: 1 - (2 * (i + 0.5)) / n, a: i * golden }));
  const regions = [40, 131, 215, 290, 356, 430, 507, 588, 660].map((i) => dots[i]!);
  return ({ t, x, y, stroke, fill, accent }) => {
    const spin = t * 0.14 + (x / w - 0.5) * 1.4, tilt = 0.3 + (y / h - 0.5) * 0.7, c = Math.cos(tilt), s = Math.sin(tilt);
    const at = (d: { y: number; a: number }): [number, number, number] => {
      const q = Math.sqrt(1 - d.y * d.y), px = Math.cos(d.a + spin) * q, pz = Math.sin(d.a + spin) * q;
      return [cx + px * R, cy - (d.y * c - pz * s) * R, pz * c + d.y * s];
    };
    const near = new Path2D(), far = new Path2D(), outline = new Path2D(), marks = new Path2D(), pulses = new Path2D();
    circle(outline, cx, cy, R + 6);
    stroke(outline);
    for (const d of dots) {
      const [px, py, z] = at(d);
      circle(z > 0 ? near : far, px, py, z > 0 ? 1.2 + z * 1.2 : 0.7);
    }
    fill(far);
    fill(near);
    regions.forEach((d, i) => {
      const [px, py, z] = at(d);
      if (z < 0) return;
      circle(marks, px, py, 4);
      circle(pulses, px, py, 5 + ((t * 14 + i * 5) % 22));
    });
    accent(pulses, 0.4, true);
    accent(marks, 1);
  };
};

/** Values: a crowd in which the ones nearest to you have been identified. */
const crowd: Scene = (w, h) => {
  const dx = 46, dy = 52, list: { x: number; y: number }[] = [];
  for (let j = 0; j * dy < h + dy; j++) for (let i = 0; i * dx < w + dx; i++) list.push({ x: i * dx + (j % 2) * 23, y: j * dy + 20 });
  return ({ t, near, stroke, accent }) => {
    const people = new Path2D(), known = new Path2D();
    for (const c of list) {
      const k = near(c.x, c.y, 190), y = c.y + Math.sin(t * 1.3 + c.x * 0.02 + c.y * 0.05) * 2 - k * 7, r = 6 + k * 2;
      const p = k > 0.18 ? known : people;
      circle(p, c.x, y, r);
      p.moveTo(c.x - r * 1.9, y + r * 3.2);
      p.quadraticCurveTo(c.x - r * 1.8, y + r * 1.5, c.x, y + r * 1.5);
      p.quadraticCurveTo(c.x + r * 1.8, y + r * 1.5, c.x + r * 1.9, y + r * 3.2);
    }
    stroke(people, 1.2);
    accent(known, 0.16);
    accent(known, 0.9, true);
  };
};

export const SCENES: Record<string, Scene> = { guilloche, traces, glyphs, bars, hex, radar, seismo, redact, print, eyes, boxes, globe, crowd };
