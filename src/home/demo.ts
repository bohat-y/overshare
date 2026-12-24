/** The verification demo in the hero: details, document, selfie, result. */
import { $, $$, store } from '../lib/dom';
import { face } from '../lib/faces';
import { rng } from '../lib/math';
import { wait } from '../lib/motion';
import { personSeed, personSurname, verified } from './person';

type Step = 0 | 1 | 2 | 3;
const STEPS: readonly Step[] = [0, 1, 2, 3];
const PROMPTS = [
  ['Look straight ahead', 'none'], ['Turn slightly left', 'translateX(-7%) rotate(-5deg)'],
  ['Turn slightly right', 'translateX(7%) rotate(5deg)'], ['Blink', 'scaleY(.97)'], ['Hold still', 'none'],
] as const;

export interface DemoState { name: string; doc: string; ctry: string; step: number }

const state: { step: Step; name: string; doc: string; ctry: string } = { step: 0, name: '', doc: 'Passport', ctry: 'Republic of Elsewhere' };
let run = 0;
let stream: MediaStream | null = null;
let pending: Promise<MediaStream> | null = null;
let photo: string | null = null;

const say = (text: string): void => { $('#dsay').textContent = text; };

function show(step: Step, focus = false): void {
  state.step = step;
  for (const i of STEPS) $(`#d${i}`).classList.toggle('on', i === step);
  $$('#prog li').forEach((li, i) => {
    li.classList.toggle('on', i <= step);
    if (i === step) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  });
  if (focus) $(`#d${step} h4`).focus({ preventScroll: true });
}

function stopCamera(): void {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  const v = $<HTMLVideoElement>('#selfVid');
  v.srcObject = null;
  v.hidden = true;
  $('#camLive').hidden = true;
}

/** Grabs a square frame, and keeps an 18 px version for the market page. Nothing leaves the device. */
function snap(): string | null {
  const v = $<HTMLVideoElement>('#selfVid');
  if (!v.videoWidth) return null;
  const side = Math.min(v.videoWidth, v.videoHeight);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  c.getContext('2d')?.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, 256, 256);
  const tiny = document.createElement('canvas');
  tiny.width = tiny.height = 18;
  const x = tiny.getContext('2d');
  if (x) {
    x.translate(18, 0);
    x.scale(-1, 1);
    x.drawImage(c, 0, 0, 18, 18);
    store.set('session', 'ovr-px', tiny.toDataURL());
  }
  return c.toDataURL('image/jpeg', 0.85);
}

function setChecks(id: string, done: number): void {
  $$(`${id} > div`).forEach((row, i) => { row.className = i < done ? 'ok' : i === done ? 'run' : ''; });
}

async function flow(): Promise<void> {
  const mine = ++run;
  const stale = (): boolean => mine !== run;
  const seed = personSeed(state.name), surname = personSurname(state.name);

  /* document */
  show(1, true);
  say('Scanning your document.');
  const cap = $('#cap');
  cap.classList.remove('locked');
  $('#docTitle').textContent = state.doc.toUpperCase();
  $('#docCountry').textContent = state.ctry.toUpperCase();
  $('#docFace').innerHTML = face(seed);
  const line = `${surname}<<${state.name}`.toUpperCase().replace(/[^A-Z<]/g, '');
  $('#docMrz').textContent = `P<ELS${line}`.padEnd(44, '<').slice(0, 44);
  for (let i = 0; i < 3; i++) {
    setChecks('#docChecks', i);
    await wait(900);
    if (stale()) return;
  }
  setChecks('#docChecks', 3);
  cap.classList.add('locked');
  await wait(700);
  if (stale()) return;

  /* selfie */
  show(2, true);
  photo = null;
  store.set('session', 'ovr-px', ''); // the market must not pair a new name with an earlier photo
  const video = $<HTMLVideoElement>('#selfVid'), prompt = $('#prompt'), ring = $('#ringP'), stand = $('#selfFace');
  stand.innerHTML = face(seed, 'large');
  stand.style.transform = 'none';
  ring.setAttribute('stroke-dasharray', '0 100');
  setChecks('#selfChecks', 0);
  if (pending) {
    prompt.textContent = 'Waiting for your camera';
    try {
      const opened = await pending;
      if (stale()) { opened.getTracks().forEach((t) => t.stop()); return; }
      stream = opened;
    } catch {
      prompt.textContent = 'No camera, using a sample face';
      await wait(1400);
    }
    pending = null;
    if (stale()) return;
  }
  if (stream) {
    video.srcObject = stream;
    video.hidden = false;
    $('#camLive').hidden = false;
    await video.play().catch(() => undefined);
  }
  for (const [i, [text, pose]] of PROMPTS.entries()) {
    prompt.textContent = text;
    say(text);
    stand.style.transform = pose;
    if (stream && i === PROMPTS.length - 1) photo = snap();
    ring.setAttribute('stroke-dasharray', `${((i + 1) / PROMPTS.length) * 100} 100`);
    if (i === 3) setChecks('#selfChecks', 1);
    await wait(stream ? 1100 : 850);
    if (stale()) return;
  }
  stopCamera();
  setChecks('#selfChecks', 2);
  prompt.textContent = 'Done';
  await wait(500);
  if (stale()) return;

  /* result */
  show(3, true);
  verified({ name: state.name, document: state.doc, country: state.ctry }, photo);
  $('#resFace').innerHTML = photo ? `<img class="cap" alt="Your selfie" src="${photo}">` : face(seed);
  $('#resName').textContent = `${state.name} ${surname}`;
  $('#resDoc').textContent = `${state.doc} · ${state.ctry}`;
  $('#resMatch').textContent = `${(98.4 + rng(seed)() * 1.4).toFixed(1)}%`;
  say(`${state.name} ${surname} is verified. Data handling: retention indefinite, used to train Aperture, shared with 312 partners.`);
  const rows = $$('#handling > div');
  rows.forEach((r) => r.classList.remove('in'));
  for (const r of rows) {
    await wait(380);
    if (stale()) return;
    r.classList.add('in');
  }
}

function backToStart(focus = true): void {
  run++;
  pending?.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => undefined);
  pending = null;
  stopCamera();
  show(0);
  say('');
  if (focus) $('#dname').focus({ preventScroll: true });
}

function pressDoc(doc: string): void {
  state.doc = doc;
  for (const b of $$('#docs button')) b.setAttribute('aria-pressed', String(b.dataset.d === doc));
}

export function mountDemo(): void {
  const name = $<HTMLInputElement>('#dname'), country = $<HTMLSelectElement>('#dctry'), error = $('#derr');
  for (const b of $$('#docs button')) b.addEventListener('click', () => pressDoc(b.dataset.d ?? 'Passport'));
  name.addEventListener('input', () => {
    if (!error.textContent) return;
    error.textContent = '';
    name.removeAttribute('aria-invalid');
  });
  $('#d0').addEventListener('submit', (e) => {
    e.preventDefault();
    const value = name.value.trim().replace(/\s+/g, ' ');
    if (!value) {
      error.textContent = 'Enter a first name to start.';
      name.setAttribute('aria-invalid', 'true');
      name.focus();
      return;
    }
    pending = null;
    if ($<HTMLInputElement>('#dcam').checked && 'mediaDevices' in navigator) {
      // Ask now, while the click still counts as permission to prompt.
      pending = navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      pending.catch(() => undefined);
    }
    state.name = value;
    state.ctry = country.value;
    store.set('local', 'ovr-name', value);
    void flow();
  });
  $('#restart').addEventListener('click', () => backToStart());
  for (const b of $$('[data-cancel]')) b.addEventListener('click', () => backToStart());
  addEventListener('pagehide', stopCamera);

  // Keep the card one height across steps, so the page does not jump.
  const body = $('.appb');
  let width = 0;
  new ResizeObserver(([entry]) => {
    const w = Math.round(entry?.contentRect.width ?? 0);
    if (!w || w === width) return;
    width = w;
    body.style.setProperty('--apph', '0px');
    let tallest = 0;
    for (const i of STEPS) {
      for (const j of STEPS) $(`#d${j}`).classList.toggle('on', j === i);
      tallest = Math.max(tallest, body.offsetHeight);
    }
    for (const j of STEPS) $(`#d${j}`).classList.toggle('on', j === state.step);
    body.style.setProperty('--apph', `${tallest}px`);
  }).observe($('.app'));
}

export const demoState = (): DemoState => ({ name: state.name, doc: state.doc, ctry: $<HTMLSelectElement>('#dctry').value, step: state.step });

export function restoreDemo(saved: Partial<DemoState>): void {
  state.name = saved.name ?? '';
  $<HTMLInputElement>('#dname').value = state.name;
  if (saved.ctry) $<HTMLSelectElement>('#dctry').value = state.ctry = saved.ctry;
  pressDoc(saved.doc ?? 'Passport');
  if ((saved.step ?? 0) > 0 && state.name) void flow();
  else show(0);
}
