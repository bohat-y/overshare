import '../styles/site.css';
import { $, $$, closest, esc } from '../lib/dom';
import { face } from '../lib/faces';
import { clamp, hash } from '../lib/math';
import { mountNav } from '../lib/nav';
import { mountScroll } from '../lib/scroll';
import { initTheme } from '../lib/theme';

interface Member { name: string | null; role: string; bio: string }
const TEAM: readonly Member[] = [
  { name: 'Mara Lindqvist', role: 'Co-founder & CEO', bio: 'Led onboarding at a European neobank before starting Overshare. Believes every face tells a story worth keeping.' },
  { name: 'Theo Okafor', role: 'Co-founder & CTO', bio: 'Wrote the first line of Aperture. Has never once written a DELETE statement.' },
  { name: 'Inês Duarte', role: 'Chief Trust Officer (interim)', bio: 'Joined in 2026. The fourth person in the role since 2024.' },
  { name: 'Daniel Haas', role: 'VP, Growth Operations', bio: 'Runs our device lab and its 12,000 phones. Each one has passed KYC.' },
  { name: 'Priya Raman', role: 'Head of Data Retention', bio: 'Her team has hit its target every quarter. The target is 100%.' },
  { name: 'Sam Moreau', role: 'General Counsel', bio: 'Wrote our privacy policy, so you never have to read it.' },
  { name: 'Kenji Sato', role: 'Head of Communications', bio: 'Has drafted eleven breach notices. Each one warmer than the last.' },
  { name: null, role: 'Chief Information Security Officer', bio: "We're hiring. Again." },
];
const JOBS = [
  ['Security Engineer', 'Lisbon or remote', 'Urgent'], ['Incident Response Lead', 'London', 'Urgent'],
  ['Crisis Communications Manager', 'Remote', ''], ['Data Retention Engineer', 'Lisbon', ''],
  ['Device Lab Technician', 'Undisclosed', ''], ['Chief Information Security Officer', 'Anywhere', 'Reopened'],
] as const;
const VACANT = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4.5 20c1.2-3.8 4-5.6 7.5-5.6s6.3 1.8 7.5 5.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

initTheme();
mountNav();

/* wall of verified people: three rows drifting in opposite directions */
$('#wall').innerHTML = [0, 1, 2].map((row) => {
  const cells = Array.from({ length: 14 }, (_, i) => `<div class="wf">${face(hash(`wall-${row}-${i}`))}</div>`).join('');
  return `<div class="wrow${row % 2 ? ' rev' : ''}"><div class="wtrack">${cells}<div class="wtrack-copy" aria-hidden="true">${cells}</div></div></div>`;
}).join('');

$('#teamG').innerHTML = TEAM.map(({ name, role, bio }) =>
  `<div class="tm${name ? '' : ' open'}"><div class="tmf">${name ? face(hash(`team-${name}`), 'large') : VACANT}</div><div class="tmb"><h3>${name ? esc(name) : 'Open role'}</h3><span>${esc(role)}</span><p>${esc(bio)}</p></div></div>`).join('');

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
