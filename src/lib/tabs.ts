/** Tab list with the expected keyboard behaviour: arrows, Home and End. */
import { $$ } from './dom';

export function tabs(list: HTMLElement, onSelect: (tab: HTMLElement) => void): (tab: HTMLElement) => void {
  const items = $$('[role=tab]', list);
  const select = (tab: HTMLElement, focus = false): void => {
    for (const t of items) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    }
    if (focus) tab.focus();
    onSelect(tab);
  };
  for (const t of items) {
    t.tabIndex = t.getAttribute('aria-selected') === 'true' ? 0 : -1;
    t.addEventListener('click', () => select(t));
  }
  list.addEventListener('keydown', (e) => {
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const to = { ArrowRight: (i + 1) % items.length, ArrowLeft: (i - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[e.key];
    const next = to === undefined ? undefined : items[to];
    if (!next) return;
    e.preventDefault();
    select(next, true);
  });
  return (tab) => select(tab);
}
