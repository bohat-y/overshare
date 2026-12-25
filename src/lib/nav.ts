/** Top navigation: mobile menu, and marking the section being read. */
import { $, $$ } from './dom';

export function mountNav(): void {
  const nav = $('nav'), button = $('#mbtn');
  const setOpen = (open: boolean): void => {
    nav.classList.toggle('open', open);
    button.setAttribute('aria-expanded', String(open));
  };
  button.addEventListener('click', (e) => {
    const open = !nav.classList.contains('open');
    setOpen(open);
    // the links come before the button, so a keyboard has to be taken to them
    if (open && e.detail === 0) $('.links a').focus();
  });
  nav.addEventListener('focusout', (e) => {
    if (e.relatedTarget instanceof Node && !nav.contains(e.relatedTarget)) setOpen(false);
  });
  for (const a of $$('.links a')) a.addEventListener('click', () => setOpen(false));
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !nav.classList.contains('open')) return;
    setOpen(false);
    button.focus();
  });
  document.addEventListener('pointerdown', (e) => {
    if (e.target instanceof Node && !nav.contains(e.target)) setOpen(false);
  });

  const links = new Map<Element, HTMLElement>();
  for (const a of $$('.links a[href^="#"]')) {
    const section = document.getElementById(a.getAttribute('href')?.slice(1) ?? '');
    if (section) links.set(section, a);
  }
  if (!links.size) return;
  const reading = new Set<Element>();
  const spy = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) reading.add(e.target);
      else reading.delete(e.target);
    }
    for (const [section, a] of links) {
      if (reading.has(section)) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  }, { rootMargin: '-45% 0px -54% 0px' });
  for (const section of links.keys()) spy.observe(section);
}
