/** Find an element that must exist. Fails loudly instead of returning null. */
export function $<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

export const $$ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T[] => [
  ...root.querySelectorAll<T>(selector),
];

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const esc = (value: unknown): string => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);

/** `closest` for event targets, which may be text nodes or the document. */
export const closest = <T extends Element = HTMLElement>(event: Event, selector: string): T | null =>
  event.target instanceof Element ? event.target.closest<T>(selector) : null;

/** Storage can throw when it is blocked. Values then last until the page is left. */
const memory = new Map<string, string>();
export const store = {
  get(area: 'local' | 'session', key: string): string | null {
    try {
      return (area === 'local' ? localStorage : sessionStorage).getItem(key);
    } catch {
      return memory.get(key) ?? null;
    }
  },
  set(area: 'local' | 'session', key: string, value: string): void {
    memory.set(key, value);
    try {
      (area === 'local' ? localStorage : sessionStorage).setItem(key, value);
    } catch {
      /* blocked */
    }
  },
  remove(area: 'local' | 'session', key: string): void {
    memory.delete(key);
    try {
      (area === 'local' ? localStorage : sessionStorage).removeItem(key);
    } catch {
      /* blocked */
    }
  },
};
