/** Infrastructure section: captions, headline numbers and the 3D view. */
import type { Stage, View } from '../datacenter/stage';
import { $, $$, closest } from '../lib/dom';
import { reduceMotion } from '../lib/motion';
import { currentPerson, currentVisitor, onPerson } from './person';

interface Caption { title: string; text: string; stats: readonly (readonly [label: string, value: string, hot?: boolean])[] }

const CAPTIONS: Record<View, Caption> = {
  inference: {
    title: 'Inference cluster',
    text: "41,208 GPUs across nine regions. Every check runs on hardware we own, so your customers' data never touches anyone else's cloud.",
    stats: [['GPUs online', '41,208'], ['p50 latency', '1.8s'], ['Uptime', '99.99%']],
  },
  training: {
    title: 'Training cluster',
    text: "This is where Aperture learns. It has seen every face that has ever passed through Overshare, including your customers'. We call it network intelligence.",
    stats: [['Faces in training set', '2.4B'], ['Faces deleted', '0', true], ['Model', 'Aperture 3']],
  },
  farm: {
    title: 'Growth operations',
    text: '12,000 phones and workstations opening accounts at fintechs around the world. Every one of them passes identity verification. Usually ours.',
    stats: [['Devices', '12,000'], ['Synthetic identities', '3.1M', true], ['KYC pass rate', '98.7%']],
  },
};
const isView = (v: unknown): v is View => typeof v === 'string' && v in CAPTIONS;

let view: View = 'inference';
let stage: Stage | null = null;
let seeking = false; // someone asked to see themselves, and the 3D view may not be there yet

function arrive(): void {
  if (!seeking || !stage || view !== 'inference') return;
  seeking = false;
  stage.find();
}

/** Takes the visitor to their own figure in the server room. */
function findVisitor(): void {
  const here = view === 'inference';
  if (!here) setView('inference');
  seeking = true;
  if (here) arrive();
}

function setView(next: View): void {
  seeking = false;
  const changed = next !== view;
  view = next;
  const c = CAPTIONS[next];
  $('#capT').textContent = c.title;
  $('#capP').textContent = c.text;
  $('#hud').innerHTML = c.stats.map(([label, value, hot]) => `<div class="${hot ? 'hot' : ''}"><b>${value}</b>${label}</div>`).join('');
  for (const b of $$('#seg button')) b.setAttribute('aria-pressed', String(b.dataset.v === next));
  if (!stage || !changed) return;
  const veil = $('#dcveil');
  veil.classList.add('on');
  setTimeout(async () => {
    // The first visit builds the room behind the veil.
    await stage?.go(next).catch((err: unknown) => console.error(err));
    if (view !== next) return; // they moved on, and that change lifts the veil
    arrive();
    requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.remove('on')));
  }, reduceMotion ? 0 : 240);
}

export function mountInfra(): void {
  $('#seg').addEventListener('click', (e) => {
    const v = closest(e, 'button')?.dataset.v;
    if (isView(v)) setView(v);
  });
  const host = $('#dc'), note = $('#dcfb');
  const controls = $('#dcctl');
  controls.addEventListener('click', (e) => {
    const act = closest(e, 'button')?.dataset.act;
    if (act === 'in') stage?.zoom(1);
    else if (act === 'out') stage?.zoom(-1);
    else if (act === 'reset') stage?.reset();
    else if (act === 'find') findVisitor();
  });
  controls.addEventListener('keydown', (e) => { if (e.key === 'Escape') stage?.reset(); });
  document.addEventListener('click', (e) => { if (closest(e, '[data-find-me]')) findVisitor(); });
  const nameButton = (): void => { $('#dcfind').textContent = currentVisitor() ? 'Find yourself' : 'Find Alex'; };
  nameButton();
  onPerson((who) => {
    nameButton();
    stage?.setVisitor(who);
  });

  const load = async (): Promise<void> => {
    try {
      const { mountStage } = await import('../datacenter/stage');
      let shown = view;
      const who = currentPerson();
      const ready = await mountStage(host, $('#tip'), shown, who);
      // the visitor may have done something in the meantime
      if (currentPerson() !== who) ready.setVisitor(currentPerson());
      while (view !== shown) await ready.go((shown = view));
      stage = ready;
      note.remove();
      controls.hidden = false;
      $('#dcveil').classList.remove('on');
      arrive();
    } catch (err) {
      console.error(err);
      note.textContent = '3D view unavailable in this browser. Picture forty thousand GPUs and a room full of phones.';
      $('#dcveil').classList.remove('on');
    }
  };
  // three.js and the models are only fetched when the section is getting close
  const near = new IntersectionObserver(([e]) => {
    if (!e?.isIntersecting) return;
    near.disconnect();
    void load();
  }, { rootMargin: '900px' });
  near.observe(host);
  setView(view);
}
