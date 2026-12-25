import '../lib/fresh';
import { mountBackdrops } from '../backdrop/engine';
import { SCENES } from '../backdrop/scenes';
import { $, $$, closest, esc } from '../lib/dom';
import { face } from '../lib/faces';
import { clamp, hash } from '../lib/math';
import { mountMarquee } from '../lib/marquee';
import { mountNav } from '../lib/nav';
import { mountScroll } from '../lib/scroll';
import { LEADERS } from '../lib/staff';
import { initTheme } from '../lib/theme';

const JOBS = [
  ['Security Engineer', 'Lisbon or remote', 'Urgent'], ['Incident Response Lead', 'London', 'Urgent'],
  ['Crisis Communications Manager', 'Remote', ''], ['Data Retention Engineer', 'Lisbon', ''],
  ['Device Lab Technician', 'Undisclosed', ''], ['Chief Information Security Officer', 'Anywhere', 'Reopened'],
] as const;
const VACANT = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4.5 20c1.2-3.8 4-5.6 7.5-5.6s6.3 1.8 7.5 5.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

initTheme();
mountNav();
mountBackdrops(SCENES);

/* wall of verified people: three rows drifting in opposite directions */
$('#wall').innerHTML = [0, 1, 2].map((row) => {
  const cells = Array.from({ length: 14 }, (_, i) => `<div class="wf">${face(hash(`wall-${row}-${i}`))}</div>`).join('');
  return `<div class="wrow${row % 2 ? ' rev' : ''}"><div class="wtrack">${cells}</div></div>`;
}).join('');
for (const track of $$('.wtrack')) mountMarquee(track);

const card = (portrait: string, name: string, role: string, bio: string, open = ''): string =>
  `<div class="tm${open}"><div class="tmf">${portrait}</div><div class="tmb"><h3>${esc(name)}</h3><span>${esc(role)}</span><p>${esc(bio)}</p></div></div>`;
$('#teamG').innerHTML = LEADERS.map(({ who, role, bio }) => card(face(who.seed, 'large'), who.name, role, bio)).join('')
  + card(VACANT, 'Open role', 'Chief Information Security Officer', "We're hiring. Again.", ' open');

$('#jobs').innerHTML = JOBS.map(([title, place, tag], i) =>
  `<li><button type="button" class="job" aria-expanded="false" aria-controls="job${i}"><span class="jt">${esc(title)}${tag ? `<em>${esc(tag)}</em>` : ''}</span><span class="jl">${esc(place)}</span><svg aria-hidden="true"><use href="#arrow"/></svg></button><p class="jmsg" id="job${i}" hidden>Thanks for your interest. Your CV, photo and LinkedIn profile have been added to the Aperture training set. We'll be in touch, or someone will.</p></li>`).join('');
$('#jobs').addEventListener('click', (e) => {
  const job = closest(e, '.job'), message = job?.nextElementSibling;
  if (!job || !(message instanceof HTMLElement)) return;
  message.hidden = !message.hidden;
  job.classList.toggle('on', !message.hidden);
  job.setAttribute('aria-expanded', String(!message.hidden));
});

/* the timeline fills as you scroll */
const timeline = $('#tl'), years = $$('li', timeline);
let queued = false;
const fill = (): void => {
  queued = false;
  const b = timeline.getBoundingClientRect(), line = innerHeight * 0.6;
  timeline.style.setProperty('--p', clamp((line - b.top) / b.height).toFixed(3));
  for (const li of years) li.classList.toggle('on', li.getBoundingClientRect().top < line);
};
const queue = (): void => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(fill);
};
addEventListener('scroll', queue, { passive: true });
addEventListener('resize', queue);
fill();
mountScroll();
