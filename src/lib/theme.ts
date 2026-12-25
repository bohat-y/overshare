/** Light or dark. Follows the system until the visitor picks one. */
import { $$, store } from './dom';

export type Theme = 'light' | 'dark';
const KEY = 'ovr-theme'; // public/theme.js applies it before the page is drawn
const system = matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<(t: Theme) => void>();

export function currentTheme(): Theme {
  const set = document.documentElement.dataset.theme;
  return set === 'light' || set === 'dark' ? set : system.matches ? 'dark' : 'light';
}

let last: Theme = currentTheme();
function refresh(): void {
  const now = currentTheme();
  for (const b of $$('[data-theme-toggle]')) b.setAttribute('aria-pressed', String(now === 'dark'));
  if (now === last) return;
  last = now;
  for (const fn of listeners) fn(now);
}

export function onTheme(fn: (t: Theme) => void): void {
  listeners.add(fn);
}

export function initTheme(): void {
  system.addEventListener('change', refresh);
  // The attribute can also be changed by a host page, so watch it rather than the button.
  new MutationObserver(refresh).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  for (const b of $$('[data-theme-toggle]')) {
    b.addEventListener('click', () => {
      const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      store.set('local', KEY, next);
    });
  }
  // the Back button can bring back a page from before the theme was changed
  addEventListener('pageshow', (e) => {
    const saved = store.get('local', KEY);
    if (e.persisted && (saved === 'light' || saved === 'dark')) document.documentElement.dataset.theme = saved;
  });
  refresh();
}
