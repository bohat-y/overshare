/** "Have you been overshared?": the breach lookup. Nothing is looked up; every number comes from the name. */
import { $, esc } from '../lib/dom';
import { face } from '../lib/faces';
import { rng } from '../lib/math';
import { countUp, reduceMotion, wait } from '../lib/motion';
import { locate } from '../lib/place';
import { currentVisitor, recognise } from './person';

const TRACES: readonly (readonly [where: string, what: string])[] = [
  ['Overshare breach #3', 'Selfie, passport scan'], ['Overshare breach #7', 'The same selfie, sharper'],
  ['Overshare breach #12', 'Everything, now with your address'], ['Aperture 3 training set', 'Your face, permanently'],
  ['Kestrelpay customer export', 'Name, date of birth'], ['Growth operations', 'You opened four bank accounts'],
  ['A spreadsheet called FINAL_v2', 'We are still looking into this one'], ['Lumora marketing list', 'Shoe size, somehow'],
  ['Backup of the backup', 'All of the above'], ['Printer tray, Lisbon office', 'Your passport, in colour'],
];
const FOOTNOTE = {
  ip: 'The town is what your IP address tells every site you open.',
  clock: "The town is a guess from your device's time zone.",
} as const;

let run = 0;

async function search(name: string): Promise<void> {
  const mine = ++run;
  const out = $('#lookR'), go = $<HTMLButtonElement>('#lookGo');
  const place = locate();
  go.disabled = true;
  out.hidden = false;
  out.innerHTML = '<div class="lkscan"><p id="lkS"></p><div class="lkbar"><i></i></div></div>';
  const status = $('#lkS'), bar = $('.lkbar i', out);
  for (let i = 1; i <= 12; i++) {
    status.textContent = `Searching breach #${i} of 12`;
    bar.style.width = `${(i / 12) * 100}%`;
    await wait(reduceMotion ? 30 : 130);
    if (mine !== run) return;
  }
  const where = await place;
  if (mine !== run) return;
  go.disabled = false;

  const who = recognise(name, where?.town), r = rng(who.seed + 12);
  const count = 23 + Math.floor(r() * 280);
  const first = Math.floor(r() * TRACES.length);
  const rows = Array.from({ length: 4 }, (_, i) => TRACES[(first + i * 3) % TRACES.length]!);
  out.innerHTML = `
    <div class="lkhead"><div class="lkface">${who.photo ? `<img alt="" src="${esc(who.photo)}">` : face(who.seed)}</div>
      <h3 tabindex="-1">Thanks for using our services, ${esc(name)}.</h3></div>
    <div class="lkfacts">
      <div><span>Your name appeared in</span><b><i data-found>${count}</i> databases</b></div>
      <div><span>Your address is</span><b>${esc(who.address)}</b></div>
    </div>
    <ul class="lkrows">${rows.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}<li class="more"><span>and ${count - rows.length} more</span></li></ul>
    <div class="lkbtns"><a class="btn pri" href="#infrastructure" data-find-me>See where we keep you</a><a class="btn ghost" href="market.html">See who's selling you</a></div>
    <p class="lkfoot">Relax, this is a joke. We searched nothing, and we made up the number and the street. ${where ? FOOTNOTE[where.source] : ''}</p>`;
  countUp($('[data-found]', out), 1200);
  $('h3', out).focus({ preventScroll: true });
}

export function mountLookup(): void {
  const input = $<HTMLInputElement>('#lookN'), error = $('#lookE');
  input.value = currentVisitor()?.name ?? '';
  input.addEventListener('input', () => {
    error.textContent = '';
    input.removeAttribute('aria-invalid');
  });
  $('#lookF').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = input.value.trim().replace(/\s+/g, ' ');
    if (name) { void search(name); return; }
    error.textContent = 'Enter a first name. We already have it, but it helps.';
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  });
}
