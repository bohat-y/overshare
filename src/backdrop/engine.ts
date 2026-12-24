/**
 * Animated line art behind section headings. A scene draws paths; the engine paints each one in a quiet
 * line colour and again in orange around the pointer, then clears a soft space around any text.
 * Only sections on screen are drawn.
 */
import { $$ } from '../lib/dom';
import { clamp, damp } from '../lib/math';
import { reduceMotion } from '../lib/motion';
import { onTheme } from '../lib/theme';

export interface Frame {
  g: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** Seconds since the page opened. */
  t: number;
  /** Point of attention: the pointer, or a slow drift when there is none. */
  x: number;
  y: number;
  /** The quiet line colour of the current theme. */
  ink: string;
  /** How close a point is to the point of attention, 0 to 1. */
  near(x: number, y: number, radius?: number): number;
  stroke(path: Path2D, width?: number): void;
  fill(path: Path2D): void;
  /** Solid orange, for the few things that should stand out. */
  accent(path: Path2D, alpha?: number, stroke?: boolean): void;
}
export type Draw = (f: Frame) => void;
/** Called again whenever the size changes. */
export type Scene = (w: number, h: number, g: CanvasRenderingContext2D) => Draw;

const REACH = 260, MAX_HEIGHT = 720, FRAME = 1000 / 45;
const TAU = Math.PI * 2;
const TEXT = 'h1,h2,h3,p,li,details,.kick,.abstats>div,.invs>div,.job,.cert';

interface Layer { host: HTMLElement; canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; scene: Scene; draw: Draw | null; w: number; h: number; x: number; y: number; heat: number; visible: boolean; ink: string; quiet: HTMLCanvasElement; quietAt: number }

let pointer: { x: number; y: number } | null = null;
const layers: Layer[] = [];
let raf = 0, last = 0;

/** A small, blurred picture of where the text is. Redone now and then, as text moves when things open or scroll. */
function mapText(l: Layer, now: number): void {
  l.quietAt = now;
  const scale = 0.25, q = l.quiet.getContext('2d');
  if (!q) return;
  l.quiet.width = Math.ceil(l.w * scale);
  l.quiet.height = Math.ceil(l.h * scale);
  // only the shadow lands on the canvas, which blurs in every browser
  const away = l.quiet.width + 200;
  q.shadowColor = 'rgb(0 0 0 / 0.9)';
  q.shadowBlur = 13;
  q.shadowOffsetX = away;
  const top = l.host.getBoundingClientRect(), range = document.createRange();
  for (const el of $$(TEXT, l.host)) {
    range.selectNodeContents(el);
    const b = range.getBoundingClientRect(), y = b.top - top.top;
    if (!b.width || !b.height || y > l.h) continue;
    q.fillRect((b.left - top.left - 10) * scale - away, (y - 4) * scale, (b.width + 20) * scale, (b.height + 8) * scale);
  }
}

function render(l: Layer, now: number, dt: number): void {
  const { g, w, h } = l, t = now / 1000;
  const b = l.host.getBoundingClientRect();
  const over = pointer !== null && pointer.x >= b.left && pointer.x <= b.right && pointer.y >= b.top && pointer.y <= b.top + h + 80;
  const gx = over ? pointer!.x - b.left : w * (0.5 + 0.42 * Math.sin(t * 0.23)), gy = over ? pointer!.y - b.top : h * (0.42 + 0.26 * Math.sin(t * 0.31 + 1));
  const ease = damp(over ? 9 : 1.6, dt);
  l.x += (gx - l.x) * ease;
  l.y += (gy - l.y) * ease;
  l.heat += ((over ? 1 : 0.45) - l.heat) * damp(4, dt);

  g.clearRect(0, 0, w, h);
  const glow = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, REACH);
  glow.addColorStop(0, `rgb(255 90 31 / ${0.85 * l.heat})`);
  glow.addColorStop(1, 'rgb(255 90 31 / 0)');
  l.draw?.({
    g, w, h, t, x: l.x, y: l.y, ink: l.ink,
    near: (x, y, radius = REACH) => l.heat * clamp(1 - Math.hypot(x - l.x, y - l.y) / radius) ** 1.5,
    stroke(path, width = 1) {
      g.lineWidth = width;
      g.strokeStyle = l.ink;
      g.stroke(path);
      g.strokeStyle = glow;
      g.stroke(path);
    },
    fill(path) {
      g.fillStyle = l.ink;
      g.fill(path);
      g.fillStyle = glow;
      g.fill(path);
    },
    accent(path, alpha = 1, stroke = false) {
      const style = `rgb(255 90 31 / ${alpha})`;
      if (stroke) { g.strokeStyle = style; g.stroke(path); } else { g.fillStyle = style; g.fill(path); }
    },
  });
  if (now - l.quietAt > 700) mapText(l, now);
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(l.quiet, 0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
}

function tick(now: number): void {
  raf = 0;
  const active = layers.filter((l) => l.visible);
  if (!active.length || document.hidden) return;
  raf = requestAnimationFrame(tick);
  if (now - last < FRAME - 2) return;
  const dt = clamp((now - last) / 1000, 0.001, 0.1);
  last = now;
  for (const l of active) render(l, now, dt);
}

/** One calm frame, for visitors who asked for less motion. */
function still(l: Layer): void {
  l.quietAt = -Infinity;
  render(l, 4000, 1);
}
function wake(): void {
  if (reduceMotion || raf || document.hidden) return;
  last = performance.now() - FRAME;
  raf = requestAnimationFrame(tick);
}

/** Fits a layer to its section. Sections far away wait their turn, so opening the page stays quick. */
function resize(l: Layer): void {
  if (!l.visible) return;
  const w = l.host.clientWidth, h = Math.min(l.host.clientHeight, MAX_HEIGHT);
  if (!w || !h || (w === l.w && h === l.h)) return;
  if (!l.w) { l.x = w * 0.75; l.y = h * 0.3; }
  l.w = w;
  l.h = h;
  const ratio = Math.min(devicePixelRatio, 1.5);
  l.canvas.width = Math.round(w * ratio);
  l.canvas.height = Math.round(h * ratio);
  l.canvas.style.height = `${h}px`;
  l.g.setTransform(ratio, 0, 0, ratio, 0, 0);
  l.draw = l.scene(w, h, l.g);
  l.quietAt = -Infinity;
  if (reduceMotion) still(l);
}

export function mountBackdrops(scenes: Record<string, Scene>): void {
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const l = layers.find((x) => x.canvas === e.target);
      if (!l) continue;
      l.visible = e.isIntersecting;
      resize(l);
    }
    wake();
  }, { rootMargin: '150px 0px' });
  const sized = new ResizeObserver((entries) => {
    for (const e of entries) for (const l of layers) if (l.host === e.target) resize(l);
  });
  for (const host of $$('[data-backdrop]')) {
    const scene = scenes[host.dataset.backdrop ?? ''];
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('2d');
    if (!scene || !g) continue;
    canvas.className = 'backdrop';
    canvas.setAttribute('aria-hidden', 'true');
    host.prepend(canvas);
    layers.push({ host, canvas, g, scene, draw: null, w: 0, h: 0, x: 0, y: 0, heat: 0.45, visible: false, ink: getComputedStyle(canvas).color, quiet: document.createElement('canvas'), quietAt: -Infinity });
    seen.observe(canvas);
    sized.observe(host);
  }
  onTheme(() => {
    for (const l of layers) {
      l.ink = getComputedStyle(l.canvas).color;
      if (reduceMotion && l.draw) still(l);
    }
  });
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') pointer = { x: e.clientX, y: e.clientY }; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer = null; });
  document.addEventListener('visibilitychange', wake);
}

export const circle = (p: Path2D, x: number, y: number, r: number): void => {
  p.moveTo(x + r, y);
  p.arc(x, y, r, 0, TAU);
};
