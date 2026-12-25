/** Scroll and pointer effects: progress bar, reveals, manifesto, magnetic buttons, tilt. */
import { $$, closest } from './dom';
import { clamp, damp } from './math';
import { countUp, finePointer, reduceMotion } from './motion';

const root = document.documentElement;
const maxY = (): number => root.scrollHeight - innerHeight;

/**
 * Eases notched mouse wheels, which otherwise jump. Trackpads already scroll smoothly and are
 * left alone, as are touch, the keyboard and the scrollbar.
 */
function smoothWheel(): (y: number) => void {
  let current = scrollY, target = scrollY, moving = false, last = 0;
  const step = (now: number): void => {
    if (!moving) return;
    const dt = clamp((now - last) / 1000, 0.001, 0.05);
    last = now;
    current += (target - current) * damp(9, dt);
    if (Math.abs(target - current) < 0.6) { current = target; moving = false; }
    scrollTo({ top: current, behavior: 'instant' });
    if (moving) requestAnimationFrame(step);
  };
  const go = (y: number): void => {
    if (!moving) current = scrollY;
    target = clamp(y, 0, maxY());
    if (moving) return;
    moving = true;
    last = performance.now();
    requestAnimationFrame(step);
  };
  addEventListener('wheel', (e) => {
    // Trackpads report the legacy delta as exactly three times the new one; wheels report steps of 120.
    const legacy = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0;
    const notched = e.deltaMode !== 0 || (legacy !== 0 && legacy % 120 === 0 && legacy !== e.deltaY * -3);
    if (!notched || e.ctrlKey || e.defaultPrevented || closest(e, 'pre,.scroll,textarea,select,[data-native]')) {
      moving = false;
      return;
    }
    e.preventDefault();
    const d = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
    go((moving ? target : scrollY) + d);
  }, { passive: false });
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { moving = false; });
  return go;
}

/** Wraps each word of the manifesto so it can light up as it is read. */
function splitWords(el: HTMLElement): HTMLElement[] {
  const walk = (node: Node): void => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType !== Node.TEXT_NODE) { walk(child); continue; }
      const out = document.createDocumentFragment();
      for (const part of (child.textContent ?? '').split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { out.append(part); continue; }
        const span = document.createElement('span');
        span.className = 'w';
        span.textContent = part;
        out.append(span);
      }
      child.replaceWith(out);
    }
  };
  walk(el);
  return $$('.w', el);
}

function mountScrollLinked(): void {
  const bar = document.createElement('div');
  bar.className = 'sprog';
  document.body.append(bar);
  const orb = document.querySelector<HTMLElement>('.hero .orb,.abh .orb');
  const copy = document.querySelector<HTMLElement>('.hcopy');
  const demo = document.querySelector<HTMLElement>('.demo');
  const manifesto = document.getElementById('sayP');
  const words = manifesto ? splitWords(manifesto) : [];
  const wide = matchMedia('(min-width:961px)');
  let queued = false;
  const update = (): void => {
    queued = false;
    const y = scrollY, vh = innerHeight;
    bar.style.transform = `scaleX(${clamp(y / Math.max(1, maxY()))})`;
    if (!reduceMotion && y < vh * 1.3) {
      if (orb) orb.style.translate = `0 ${y * 0.35}px`;
      // Only side by side: when stacked, the copy would fade while still being read.
      if (copy) {
        copy.style.translate = wide.matches ? `0 ${y * 0.12}px` : '';
        copy.style.opacity = wide.matches ? String(clamp(1 - y / (vh * 0.9), 0.15)) : '';
      }
      if (demo) demo.style.translate = wide.matches ? `0 ${y * -0.05}px` : '';
    }
    if (manifesto && words.length) {
      const b = manifesto.getBoundingClientRect();
      const k = reduceMotion ? 1 : clamp((vh * 0.82 - b.top) / (b.height + vh * 0.3));
      const lit = Math.round(k * words.length * 1.02);
      words.forEach((w, i) => w.classList.toggle('lit', i < lit));
    }
  };
  const queue = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  update();
}

const REVEAL = '.sec-h>*,.stat,.crow,.cert,.bstats>div,.faq details,.pp.on>*,.dcw,.code,.cmpw,.tc,.calc,.apstats>div,.cap2>*,.trow,.val,.tm,.invs>div,.off,.jobs>li,.abstats>div';

function mountReveals(): void {
  if (!reduceMotion) {
    const seen = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('in');
        seen.unobserve(e.target);
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    for (const el of $$(REVEAL)) {
      if (el.closest('.hero,.apin') || el.getBoundingClientRect().top < innerHeight) continue;
      const siblings = [...(el.parentElement?.children ?? [])].filter((x) => x.matches(REVEAL));
      el.style.setProperty('--d', `${Math.min(siblings.indexOf(el), 6) * 0.07}s`);
      el.setAttribute('data-rv', '');
      seen.observe(el);
    }
  }
  const counters = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting || !(e.target instanceof HTMLElement)) continue;
      countUp(e.target, 1600);
      counters.unobserve(e.target);
    }
  }, { threshold: 0.6 });
  for (const el of $$('[data-count]')) counters.observe(el);
}

/** Position of the pointer inside an element, from -0.5 to 0.5. */
const within = (el: HTMLElement, e: PointerEvent): { x: number; y: number; w: number; h: number } => {
  const b = el.getBoundingClientRect();
  return { x: (e.clientX - b.left) / b.width - 0.5, y: (e.clientY - b.top) / b.height - 0.5, w: b.width, h: b.height };
};

function mountPointer(): void {
  const hero = document.querySelector<HTMLElement>('.hero,.abh');
  hero?.addEventListener('pointermove', (e) => {
    const b = hero.getBoundingClientRect();
    hero.style.setProperty('--mx', `${e.clientX - b.left}px`);
    hero.style.setProperty('--my', `${e.clientY - b.top}px`);
  });
  for (const b of $$('.hero .btn,.cta .btn,nav .btn.pri')) {
    if (b.closest('.app')) continue;
    b.classList.add('mag');
    b.addEventListener('pointermove', (e) => {
      const { x, y, w, h } = within(b, e);
      b.style.transform = `translate(${x * w * 0.2}px,${y * h * 0.3}px)`;
    });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  }
  for (const c of $$('.cert,.crow.us,.bstats>div,.tm,.val,.off')) {
    c.classList.add('tilt');
    c.addEventListener('pointermove', (e) => {
      const { x, y } = within(c, e);
      c.style.transform = `perspective(900px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 7).toFixed(2)}deg)`;
    });
    c.addEventListener('pointerleave', () => { c.style.transform = ''; });
  }
}

export function mountScroll(): void {
  const eased = finePointer && !reduceMotion ? smoothWheel() : null;
  document.addEventListener('click', (e) => {
    const link = closest<HTMLAnchorElement>(e, 'a[href^="#"]');
    const id = link?.getAttribute('href')?.slice(1);
    const target = id ? document.getElementById(id) : null;
    if (!link || !id || !target || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    history.replaceState(null, '', `#${id}`);
    const top = target.getBoundingClientRect().top + scrollY - (id === 'aperture' ? 0 : 76);
    if (eased) eased(top);
    else scrollTo({ top, behavior: reduceMotion ? 'instant' : 'smooth' });
    // Move the reading position too, so the next Tab continues from there.
    // A section with one obvious field starts there, unless that would pop up a touch keyboard.
    const field = finePointer && target.tagName !== 'MAIN' ? target.querySelector<HTMLElement>('[data-first]') : null;
    if (!field && !target.hasAttribute('tabindex')) target.tabIndex = -1;
    (field ?? target).focus({ preventScroll: true });
  });
  mountScrollLinked();
  mountReveals();
  if (finePointer && !reduceMotion) mountPointer();
}
