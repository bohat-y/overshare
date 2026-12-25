/** The joke breach page: a deliberately crude dark-web market. Everything on it is generated. */
import { currentPerson, currentVisitor, visitorPicture } from '../home/person';
import { $, $$, closest, esc } from '../lib/dom';
import { faceUrl } from '../lib/faces';
import { fmt } from '../lib/format';
import { COUNTRIES as VISITOR_COUNTRIES } from '../lib/identity';
import { hash, pick, rng, type Rng } from '../lib/math';
import { countUp, reduceMotion } from '../lib/motion';
import { STAFF } from '../lib/staff';
import { mountDesk, openAdmin, openOrder, refreshDesk, type Goods } from '../market/desk';
import { leakToConsole, passedGate, passGate } from '../market/secrets';

const BTC = 91_240, XMR = 214.1;
const FIRST = ['Maria', 'James', 'Aisha', 'Chen', 'Lukas', 'Sofia', 'Daniel', 'Priya', 'Omar', 'Emma', 'Kenji', 'Lucia', 'Noah', 'Fatima', 'Ivan', 'Grace'] as const;
const LAST = ['Kowalski', 'Haddad', 'Nguyen', 'Silva', 'Okafor', 'Lindqvist', 'Moreau', 'Tanaka', 'Rossi', 'Dubois', 'Patel', 'Fischer'] as const;
const COUNTRIES = ['DE', 'US', 'GB', 'FR', 'BR', 'IN', 'PL', 'ES', 'NG', 'JP', 'SE', 'IT', 'NR', 'TV', 'LI'] as const;

/** Everything with a buy button. The button carries the position in this list. */
const goods: Goods[] = [];
function buyButton(item: string, usd: number, gets: string, extra: Partial<Goods> = {}): string {
  goods.push({ item, price: usd / XMR / 1.04, gets, ...extra });
  return `<button type="button" class="buy" data-buy="${goods.length - 1}">buy</button>`;
}

const redact = (s: string): string => s.slice(0, 2) + '*'.repeat(Math.max(3, s.length - 2));
const fakeName = (r: Rng): string => `${redact(pick(r, FIRST))} ${redact(pick(r, LAST))}`;
const fakeBirth = (r: Rng): string => `19${6 + Math.floor(r() * 4)}*-**-${String(1 + Math.floor(r() * 28)).padStart(2, '0')}`;
const fakeDoc = (r: Rng): string => `${pick(r, ['PASS', 'DL', 'ID'])} ****${1000 + Math.floor(r() * 8999)}`;

/* ---------- listings ---------- */
interface Listing { item: string; qty: string; btc: number | null; gets: string; extra?: Partial<Goods> }
const LISTINGS: readonly Listing[] = [
  { item: 'Overshare KYC full dump, breach #12 (selfie + doc + liveness, 1.2M rows, csv+jpg)', qty: '1', btc: 4.2, extra: { secret: 'dump' }, gets: 'delivered. you now own 1,204,337 people, which makes you the data controller. their 48,211 deletion requests have been forwarded to you.' },
  { item: 'Fullz w/ face: selfie, passport or DL scan, DOB, address', qty: '880,112', btc: 14 / BTC, gets: 'delivered: one Daniel Haas, VP Growth Operations. it is always Daniel Haas.' },
  { item: 'EU passports only, high-res scans, bulk 10k', qty: '38 lots', btc: 0.42, gets: 'delivered: 10,000 passports. all of them are Andrea Moran.' },
  { item: 'Liveness videos (blink + head turn), mp4, bulk 1k', qty: '412 lots', btc: 0.031, gets: 'delivered: 1,000 strangers blinking at you. two of them are winking.' },
  { item: 'Verified fintech accounts, KYC passed (aged 30d)', qty: '31,200', btc: 25 / BTC, gets: 'delivered: one bank account, balance -$12.40. it is your problem now.' },
  { item: '"Aperture 3" face model weights (leaked)', qty: '2', btc: 0.3, gets: 'delivered: aperture3.bin, 41 bytes. it says: if (face) return "verified"; // TODO: model' },
  { item: 'Overshare staff directory (badge photo, home address, password)', qty: '1', btc: 0, gets: 'delivered. it is the table further down. you could have scrolled.' },
  { item: 'Overshare admin panel access', qty: '0', btc: null, gets: '' },
];
$('#lst').innerHTML = LISTINGS.map(({ item, qty, btc, gets, extra }, i) => {
  const name = `<td>${esc(item)}${i === 0 ? '<span class="new">HOT</span>' : ''}</td><td class="num">${qty}</td>`;
  if (btc === null) return `<tr>${name}<td class="num">-</td><td class="num">-</td><td class="num"><span class="r">SOLD OUT</span></td><td></td></tr>`;
  const usd = btc * BTC;
  return `<tr>${name}<td class="num">${(usd / XMR / 1.04).toFixed(usd < 1000 ? 3 : 1)}</td><td class="num">${btc.toFixed(btc < 0.01 ? 6 : 2)}</td><td class="num">$${fmt(usd)}</td><td>${buyButton(item, usd, gets, extra)}</td></tr>`;
}).join('');

/* ---------- pictures ---------- */
async function setFace(img: HTMLImageElement, seed: number, pixels?: number): Promise<void> {
  const url = await faceUrl(seed, 128);
  if (!pixels) { img.src = url; return; }
  const source = new Image();
  source.src = url;
  await source.decode().catch(() => undefined);
  const c = document.createElement('canvas');
  c.width = c.height = pixels;
  c.getContext('2d')?.drawImage(source, 0, 0, pixels, pixels);
  img.src = c.toDataURL();
}

/* ---------- sample records; a visitor who gave us a name shows up first ---------- */
interface Row { seed: number; name: string; country: string; birth: string; doc: string; price: number; picture?: string | null; fresh?: boolean }
function fillSamples(): void {
  const rows: Row[] = [];
  if (currentVisitor()) {
    const me = currentPerson(), cut = me.name.lastIndexOf(' ');
    rows.push({
      seed: me.seed, name: `${redact(me.name.slice(0, cut))} ${redact(me.name.slice(cut + 1))}`, country: VISITOR_COUNTRIES[me.country]?.[0] ?? 'NR', birth: '19**-**-**',
      doc: `${me.document === 'Passport' ? 'PASS' : me.document.startsWith('Driver') ? 'DL' : 'ID'} ****${me.number.slice(-4)}`, price: 14, picture: visitorPicture(), fresh: true,
    });
  }
  const base = Math.floor(Math.random() * 1e6);
  for (let i = 0; i < 10; i++) {
    const r = rng(base + i);
    rows.push({ seed: base + i, name: fakeName(r), country: pick(r, COUNTRIES), birth: fakeBirth(r), doc: fakeDoc(r), price: pick(r, [11, 14, 14, 18, 22]) });
  }
  const body = $('#fz');
  body.innerHTML = rows.map((p) => `<tr><td><div class="px"><img alt=""></div></td><td>${esc(p.name)}${p.fresh ? '<span class="new">NEW</span>' : ''}</td><td>${p.country}</td><td class="mono">${p.birth}</td><td class="mono">${esc(p.doc)}</td><td class="g">yes</td><td class="num">$${p.price} ${buyButton(`1 record: ${p.name}`, p.price, p.fresh ? 'delivered: you. congratulations on buying yourself back. the vendor kept a copy.' : 'delivered: 1 person, slightly used. the vendor kept the original, a copy, and a backup of the copy.')}</td></tr>`).join('');
  $$<HTMLImageElement>('img', body).forEach((img, i) => {
    const p = rows[i];
    if (!p) return;
    if (p.picture?.startsWith('data:image/png;base64,')) img.src = p.picture;
    else void setFace(img, p.seed, 18);
  });
}

/* ---------- our own people, in full ---------- */
$('#stf').innerHTML = STAFF.map(({ who, role, password }) => `<tr><td><div class="px big"><img alt=""></div></td><td>${esc(who.name)}</td><td>${esc(role)}</td><td class="mono">${who.number}</td><td class="mono">${who.born}</td><td>${esc(who.address)}</td><td class="mono y">${esc(password)}</td></tr>`).join('')
  + '<tr id="ciso"><td><div class="px big"></div></td><td class="dim">(vacant)</td><td>Chief Information Security Officer</td><td class="mono">-</td><td class="mono">-</td><td class="dim">left the building</td><td class="mono y">still works</td></tr>';

/* ---------- most requested profiles ---------- */
const TOP = Array.from({ length: 8 }, (_, i) => {
  const seed = hash(`top-${i}`), r = rng(seed);
  return {
    seed, name: fakeName(r), country: pick(r, COUNTRIES),
    views: Math.floor(48000 / (i + 1.3) + r() * 900), downloads: Math.floor(9000 / (i + 1.6) + r() * 300),
    tags: [pick(r, ['HD selfie', 'liveness', 'passport', 'DL', 'ID', 'video', 'verified acct']), r() < 0.5 ? 'EU' : '+address', ...(i < 2 ? ['hot'] : [])],
    birth: fakeBirth(r), doc: fakeDoc(r), client: pick(r, ['Kestrelpay', 'Northvale', 'lumora', 'Tandemly', 'Brightwire', 'Quillit']),
  };
});
type Profile = (typeof TOP)[number];
$('#top').innerHTML = TOP.map((p, i) => `<tr><td class="num">${i + 1}</td><td><div class="px big"><img alt=""></div></td><td>${esc(p.name)}</td><td>${p.country}</td><td class="num">${fmt(p.views)}</td><td class="num">${fmt(p.downloads)}</td><td>${p.tags.map((t) => `<span class="tg${t === 'hot' ? ' h' : ''}">${t}</span>`).join('')}</td><td><button type="button" class="lnk" data-view="${i}">view</button> | <button type="button" class="lnk" data-dl="${i}">sample</button></td></tr>`).join('');

const profile = $<HTMLDialogElement>('#prof');
let open: Profile | null = null;
let download = 0;

function startDownload(): void {
  if (!open) return;
  clearInterval(download);
  const status = $('#pDlT'), bar = $('#pDlB'), get = $<HTMLButtonElement>('#pGet');
  const file = `sample_${open.seed % 100000}.zip`;
  $('#pDl').hidden = false;
  get.disabled = true;
  let k = 0;
  download = window.setInterval(() => {
    k = Math.min(100, k + Math.random() * 9);
    bar.style.width = `${k}%`;
    status.textContent = `GET ${file}  ${(k * 4.12).toFixed(0)} KB / 412 KB  ${(30 + Math.random() * 40).toFixed(0)} KB/s`;
    if (k < 100) return;
    clearInterval(download);
    status.innerHTML = '<span class="r">error: mirror reset by peer. guests are limited to 0 samples per session. post vendor bond to unlock.</span>';
  }, reduceMotion ? 60 : 220);
}

function openProfile(i: number, start: boolean): void {
  const p = TOP[i];
  if (!p) return;
  open = p;
  $('#pId').textContent = `#${4471000 + i * 37}`;
  const picture = $<HTMLImageElement>('#pImg');
  picture.removeAttribute('src');
  void faceUrl(p.seed, 448).then((url) => { if (open === p) picture.src = url; });
  $('#pKv').innerHTML = ([
    ['name', p.name], ['country', p.country], ['dob', p.birth], ['document', p.doc], ['address', '** ******* St, ******'],
    ['phone', `+** *** *** **${(p.seed % 90) + 10}`], ['verified at', `${p.client} (via Overshare)`],
    ['liveness', 'blink + head turn, mp4, 2.1 MB'], ['selfie', '1024x1024 jpg'], ['retention', 'forever'],
  ] as const).map(([k, v]) => `<tr><td>${k}</td><td class="mono">${esc(v)}</td></tr>`).join('');
  $('#pDl').hidden = true;
  $<HTMLButtonElement>('#pGet').disabled = false;
  profile.showModal();
  if (start) startDownload();
}
$('#pGet').addEventListener('click', startDownload);
$('#pClose').addEventListener('click', () => profile.close());
profile.addEventListener('close', () => clearInterval(download));
profile.addEventListener('click', (e) => { if (e.target === profile) profile.close(); });

document.addEventListener('click', (e) => {
  const view = closest(e, '[data-view]'), sample = closest(e, '[data-dl]'), buy = closest<HTMLButtonElement>(e, '[data-buy]');
  const wanted = buy && goods[Number(buy.dataset.buy)];
  if (view) openProfile(Number(view.dataset.view), false);
  else if (sample) openProfile(Number(sample.dataset.dl), true);
  else if (wanted) openOrder(wanted, buy);
  else if (closest(e, 'a[href="#"]:not([data-wallet])')) {
    e.preventDefault();
    if (closest(e, '[data-admin]')) openAdmin();
    else {
      $('#mkmsg').innerHTML = closest(e, '[data-support]')
        ? 'support: we cannot help you. whatever it is, it is probably in <a href="/logs/prod-log.txt">the logs</a>.'
        : 'access denied: guests cannot open this page. post vendor bond.';
      scrollTo({ top: 0 });
    }
  }
});

/* ---------- feedback ---------- */
const FEEDBACK = [
  ['b1tw1zard', '+1', 'legit. scans HD, faces centered, mrz readable. will buy again'], ['anon_77', '+1', 'liveness vids work on 2 of 3 platforms i tried'],
  ['krypt0nite', '0', 'some selfies blinking lol. otherwise ok'], ['xX_null_Xx', '+1', 'vendor replied in 10 min, gave bonus 50 fullz'],
  ['m00nb4g', '-1', 'escrow down AGAIN. had to FE'], ['quietfox', '+1', 'found my own passport in the sample. 5 stars i guess'],
] as const;
$('#fb').innerHTML = FEEDBACK.map(([user, score, text], i) => `<div><span class="${score === '+1' ? 'g' : score === '-1' ? 'r' : 'y'}">[${score}]</span> <b>${user}</b> <span class="dim">${i + 1}d ago</span><br>${esc(text)}</div>`).join('');

/* ---------- slow loading: rows trickle in, numbers count up ---------- */
function trickle(): void {
  const rows = $$('#mkMain tbody tr');
  rows.forEach((r, i) => {
    r.classList.add('ld');
    setTimeout(() => {
      r.classList.remove('ld');
      for (const cell of $$('td.num', r)) {
        const text = cell.firstChild;
        if (text?.nodeType !== Node.TEXT_NODE || !/\d/.test(text.textContent ?? '')) continue;
        const span = document.createElement('span');
        span.textContent = text.textContent;
        text.replaceWith(span);
        countUp(span, 900);
      }
    }, reduceMotion ? 0 : 180 + i * 70 + Math.random() * 120);
  });
  for (const el of $$('[data-n]')) countUp(el, 2200);
  $$<HTMLImageElement>('#top img').forEach((img, i) => { const p = TOP[i]; if (p) void setFace(img, p.seed); });
  $$<HTMLImageElement>('#stf img').forEach((img, i) => { const p = STAFF[i]; if (p) void setFace(img, p.who.seed); });

  let records = 1_204_337;
  const live = $$('[data-n]').filter((el) => el.dataset.final === '1,204,337');
  setTimeout(() => setInterval(() => {
    records += 1 + Math.floor(Math.random() * 40);
    for (const el of live) el.textContent = el.dataset.final = fmt(records);
  }, 1800), 2400);
}

/* ---------- the way in: a queue, then a captcha ---------- */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
let code = '';
function drawCaptcha(): void {
  const x = $<HTMLCanvasElement>('#capC').getContext('2d');
  if (!x) return;
  code = Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
  x.fillStyle = '#d8d8d8';
  x.fillRect(0, 0, 220, 64);
  for (let i = 0; i < 300; i++) {
    x.fillStyle = `rgba(0,0,0,${Math.random() * 0.25})`;
    x.fillRect(Math.random() * 220, Math.random() * 64, 1.5, 1.5);
  }
  [...code].forEach((letter, i) => {
    x.save();
    x.translate(24 + i * 38, 40 + Math.random() * 10 - 5);
    x.rotate((Math.random() - 0.5) * 0.7);
    x.font = `bold ${28 + Math.random() * 8}px DejaVu Sans Mono,monospace`;
    x.fillStyle = ['#222', '#333', '#402', '#024'][i % 4] ?? '#222';
    x.fillText(letter, -10, 0);
    x.restore();
  });
  x.strokeStyle = '#333';
  x.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    x.beginPath();
    x.moveTo(0, Math.random() * 64);
    x.bezierCurveTo(70, Math.random() * 64, 150, Math.random() * 64, 220, Math.random() * 64);
    x.stroke();
  }
  $<HTMLInputElement>('#capA').value = '';
}

function enter(): void {
  $('#gate').hidden = true;
  $('#mkMain').hidden = false;
  fillSamples();
  trickle();
  refreshDesk();
}

function queueUp(): void {
  const captcha = $('#capt'), queue = $('#queue');
  let position = 37;
  const timer = setInterval(() => {
    position = Math.max(0, position - Math.ceil(Math.random() * 7));
    $('#qpos').textContent = String(position);
    $('#qeta').textContent = `00:${String(Math.ceil((position / 4) * 0.6)).padStart(2, '0')}`;
    $('#qbar').style.width = `${((37 - position) / 37) * 100}%`;
    if (position > 0) return;
    clearInterval(timer);
    setTimeout(() => {
      queue.hidden = true;
      captcha.hidden = false;
      drawCaptcha();
      $('#capA').focus();
    }, 400);
  }, reduceMotion ? 150 : 600);
}
$('#capR').addEventListener('click', drawCaptcha);
$('#gateF').addEventListener('submit', (e) => {
  e.preventDefault();
  if ($<HTMLInputElement>('#capA').value.trim().toUpperCase() !== code) {
    $('#gerr').textContent = 'wrong captcha. try again.';
    drawCaptcha();
    return;
  }
  passGate();
  enter();
  scrollTo(0, 0);
});

let session = 899, orders = 3118;
setInterval(() => {
  session = session > 0 ? session - 1 : 899;
  $('#sess').textContent = `${Math.floor(session / 60)}:${String(session % 60).padStart(2, '0')}`;
}, 1000);
setInterval(() => { $('#ord').textContent = fmt((orders += Math.floor(Math.random() * 3))); }, 2500);

mountDesk();
leakToConsole();
// after a log out, the Back button must not bring the open market back
addEventListener('pageshow', (e) => { if (e.persisted && !passedGate()) location.reload(); });
if (passedGate()) enter();
else queueUp();
