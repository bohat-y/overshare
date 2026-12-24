/** Pricing calculator. The network credit outgrows the price at high volume, so the total goes negative. */
import { $, $$ } from '../lib/dom';
import { fmt, money } from '../lib/format';

export interface Quote { volume: number; base: number; aml: number; fraud: number; credit: number; perCheck: number; total: number }

/** `slider` runs from 0 to 100 and maps to 1k..1M checks on a log scale. */
export function quote(slider: number, aml: boolean, fraud: boolean): Quote {
  const volume = Math.round((1000 * 10 ** ((3 * slider) / 100)) / 100) * 100;
  const base = volume < 10_000 ? 1.2 : volume < 100_000 ? 0.85 : 0.55;
  const credit = 0.3 + 0.48 * (slider / 100);
  const a = aml ? 0.15 : 0, f = fraud ? 0.1 : 0;
  const perCheck = base + a + f - credit;
  return { volume, base, aml: a, fraud: f, credit, perCheck, total: perCheck * volume };
}

const slider = (): HTMLInputElement => $<HTMLInputElement>('#vol');
const checked = (id: string): boolean => $<HTMLInputElement>(id).checked;
export const pricingState = () => ({ vol: slider().value, aml: checked('#oAml'), fr: checked('#oFraud') });

export function calculate(): void {
  const at = Number(slider().value);
  const q = quote(at, checked('#oAml'), checked('#oFraud'));
  const row = (label: string, value: number, attrs = ''): string => `<div${attrs}><span>${label}</span><span>${money(value)} / check</span></div>`;
  $('#volOut').textContent = fmt(q.volume);
  slider().style.setProperty('--fill', `${at}%`);
  slider().setAttribute('aria-valuetext', `${fmt(q.volume)} verifications per month`);
  const total = $('#tot');
  total.textContent = money(q.total, 0);
  total.classList.toggle('neg', q.total < 0);
  $('#brk').innerHTML =
    row('Verification', q.base) +
    (q.aml ? row('Screening', q.aml) : '') +
    (q.fraud ? row('Fraud signals', q.fraud) : '') +
    row('Overshare Network credit', -q.credit, ' class="neg"') +
    row(q.perCheck < 0 ? 'We pay you' : 'Effective price', Math.abs(q.perCheck), ' class="sum"');
  for (const b of $$('#ticks button')) b.setAttribute('aria-pressed', String(Math.abs(Number(b.dataset.at) - at) < 1));
}

export function mountPricing(): void {
  for (const id of ['#vol', '#oAml', '#oFraud']) $(id).addEventListener('input', calculate);
  $('#ticks').addEventListener('click', (e) => {
    const at = e.target instanceof HTMLElement ? e.target.dataset.at : undefined;
    if (at === undefined) return;
    slider().value = at;
    calculate();
  });
}

export function restorePricing(saved: { vol?: string; aml?: boolean; fr?: boolean }): void {
  if (saved.vol != null) slider().value = saved.vol;
  if (saved.aml != null) $<HTMLInputElement>('#oAml').checked = saved.aml;
  if (saved.fr != null) $<HTMLInputElement>('#oFraud').checked = saved.fr;
  calculate();
}
