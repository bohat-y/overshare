/** Product tabs and the document extraction preview. */
import { $, $$, closest } from '../lib/dom';
import { face } from '../lib/faces';
import { hash } from '../lib/math';
import { reduceMotion } from '../lib/motion';
import { tabs } from '../lib/tabs';

const FIELDS: readonly (readonly [label: string, value: string])[] = [
  ['Document type', 'Passport'], ['Surname', 'KOWALSKI'], ['Given names', 'ALEX'], ['Date of birth', '14 MAR 1991'],
  ['Document no.', 'X4471023'], ['Expiry', '02 JUN 2031'], ['Stored until', 'Never deleted'],
];
const PRINTED = FIELDS.length - 1; // the last field isn't on the passport, so it frames the whole card

export function mountProduct(): void {
  tabs($('#ptabs'), (tab) => {
    for (const p of $$('.pp')) p.classList.toggle('on', p.dataset.pp === tab.dataset.p);
  });
  const alex = hash('ext-alex');
  $('#extFace').innerHTML = face(alex);
  $('#mA').innerHTML = face(alex, 'large');
  $('#mB').innerHTML = face(alex, 'large');

  const list = $('#flds'), marker = $('#extHl'), card = $('#extDoc'), lines = $('#extLines');
  lines.innerHTML = FIELDS.slice(0, PRINTED).map(([, v]) => `<b>${v}</b>`).join('');
  list.innerHTML = FIELDS.map(([k, v], i) => `<div data-i="${i}"><span>${k}</span><b>${v}</b></div>`).join('');
  const rows = $$('div', list), printed = $$('b', lines);
  let current = 0, held = false;
  const highlight = (i: number): void => {
    current = i;
    // layout offsets, not on-screen rectangles: those are off while the panel is animating in
    const line = printed[i], pad = 3;
    const [x, y, w, h] = line
      ? [line.offsetLeft - pad, line.offsetTop - pad, line.offsetWidth + pad * 2, line.offsetHeight + pad * 2]
      : [pad, pad, card.clientWidth - pad * 2, card.clientHeight - pad * 2];
    Object.assign(marker.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
    rows.forEach((d, k) => d.classList.toggle('act', k === i));
  };
  list.addEventListener('pointerover', (e) => {
    const d = closest(e, 'div[data-i]');
    if (d) { held = true; highlight(Number(d.dataset.i)); }
  });
  list.addEventListener('pointerleave', () => { held = false; });
  new ResizeObserver(() => highlight(current)).observe(card);
  if (!reduceMotion) setInterval(() => { if (!held && !document.hidden) highlight((current + 1) % FIELDS.length); }, 1700);
}
