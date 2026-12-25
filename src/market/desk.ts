/** Everything on the dump page that involves money or access: the wallet, orders, downloads, the admin panel and the final prize. */
import { currentPerson, currentVisitor, visitorPicture } from '../home/person';
import { onCookieEdit } from '../lib/cookies';
import { $, $$, closest, esc } from '../lib/dom';
import { faceUrl } from '../lib/faces';
import { reduceMotion } from '../lib/motion';
import type { FileKind } from './files';
import { accuse, balance, discover, found, insider, isAdmin, keep, logOut, restoreWallet, SECRETS, spend, userName, type Secret } from './secrets';
import type { Person } from './strangers';
import { openToken } from './token';

export interface Goods {
  item: string;
  /** Price in XMR. */
  price: number;
  /** What the buyer finds in the box. */
  gets: string;
  file: FileKind;
  /** Whose record it is, for files about one person. */
  person?: Person;
  /** Listings are remembered under this name once paid for. */
  key?: string;
  bought?: boolean;
  /** Marks the purchase that counts as a secret. */
  secret?: Secret;
}

const xmr = (n: number): string => n.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const order = $<HTMLDialogElement>('#order'), wallet = $<HTMLDialogElement>('#wal');

/** Fills a bar, then carries on. */
function run(bar: HTMLElement, ms: number, done: () => void): void {
  bar.style.width = '0';
  let k = 0;
  const timer = setInterval(() => {
    k = Math.min(100, k + 6 + Math.random() * 10);
    bar.style.width = `${k}%`;
    if (k < 100) return;
    clearInterval(timer);
    done();
  }, reduceMotion ? 20 : ms / 9);
}

/* ---------- account bar, admin panel and the staff list follow the token ---------- */
function refresh(): void {
  $('#who').textContent = userName();
  $('#bal').textContent = xmr(balance());
  $('#wBal').textContent = xmr(balance());
  const admin = isAdmin();
  $('#adm').hidden = !admin;
  $('#admN').textContent = admin ? '(1)' : '(0)';
  if (found().has('insider')) $('#owner').textContent = `${insider()?.who.name ?? 'someone'}. promoted.`;
  if (admin && !$('#mkMain').hidden) celebrate('admin');
  showProgress();
}

function showProgress(): void {
  const n = found().size, note = $('#secr');
  note.hidden = n === 0;
  note.textContent = `secrets found: ${n} of ${SECRETS.length}`;
  if (n === SECRETS.length) joinStaff();
}

/** Everyone who works here is in the dump, so the new security chief is too. */
function joinStaff(): void {
  const row = $('#ciso');
  if (row.dataset.hired) return;
  row.dataset.hired = '1';
  const known = currentVisitor(), me = currentPerson();
  const cells = known ? [me.name, me.number, me.born, me.address] : [userName(), 'pending', '**-***-****', 'we will find out'];
  const [name = '', id = '', born = '', address = ''] = cells.map(esc);
  row.innerHTML = `<td><div class="px big"></div></td><td>${name}<span class="new">NEW</span></td><td>Chief Information Security Officer</td><td class="mono">${id}</td><td class="mono">${born}</td><td>${address}</td><td class="mono y">still works</td>`;
  if (!known) return;
  const picture = new Image();
  picture.alt = '';
  $('.px', row).append(picture);
  const selfie = visitorPicture();
  if (selfie?.startsWith('data:image/png;base64,')) picture.src = selfie;
  else void faceUrl(me.seed, 128).then((url) => { picture.src = url; });
}

function celebrate(secret: Secret): void {
  if (!discover(secret)) return;
  showProgress();
  if (found().size < SECRETS.length) return;
  $('#oT').textContent = 'You are hired';
  $('#oBody').innerHTML = `<p class="g">you found our wallet, our admin panel, our biggest breach and the person who sold it.</p>
    <p>that is four more problems than our last four security chiefs found. the job is yours, starting yesterday.</p>
    <p>welcome, <b>Chief Information Security Officer</b>. your details have been added to the staff dump.</p>
    <p><button type="button" data-staff>see my record</button></p>`;
  wallet.close();
  if (!order.open) order.showModal();
}

/* ---------- wallet ---------- */
function openWallet(): void {
  refresh();
  $('#wMsg').textContent = '';
  wallet.showModal();
}

$('#wForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $<HTMLTextAreaElement>('#wSeed'), message = $('#wMsg');
  const problem = restoreWallet(input.value);
  message.className = problem ? 'r' : 'g';
  if (problem) { message.textContent = problem; return; }
  input.value = '';
  refresh();
  message.textContent = 'wallet restored. welcome back, overshare treasury. nobody will notice.';
  celebrate('wallet');
});

/* ---------- downloads ---------- */
/** Makes the file and hands it over. The button shows how it went. */
export async function download(kind: FileKind, person: Person | undefined, button: HTMLButtonElement): Promise<boolean> {
  button.disabled = true;
  button.textContent = 'packing...';
  let ok = false;
  try {
    const { pack, save } = await import('./files');
    save(await pack(kind, person));
    ok = true;
  } catch (e) {
    console.error(e);
  }
  button.textContent = ok ? 'download' : 'failed, retry';
  button.disabled = false;
  return ok;
}

/* ---------- orders ---------- */
let current: { goods: Goods; button: HTMLButtonElement } | null = null;
/** The last secret waits for the order window to close, so it does not cover the download. */
let waiting: Secret | null = null;

export function openOrder(goods: Goods, button: HTMLButtonElement): void {
  if (goods.bought) { void download(goods.file, goods.person, button); return; }
  current = { goods, button };
  const have = balance();
  $('#oT').textContent = `Order #${Math.floor(1e5 + Math.random() * 9e5)}`;
  const lines = `<table class="kv"><tr><td>item</td><td>${esc(goods.item)}</td></tr><tr><td>price</td><td class="mono">${xmr(goods.price)} XMR</td></tr><tr><td>wallet</td><td class="mono">${xmr(have)} XMR</td></tr></table>`;
  $('#oBody').innerHTML = have <= 0
    ? '<p class="r">ERROR: escrow service unavailable.</p><p>direct payment only. your <button type="button" class="lnk" data-wallet>wallet</button> is empty.</p>'
    : have < goods.price
      ? `${lines}<p class="r">insufficient funds: ${xmr(goods.price - have)} XMR short.</p>`
      : `${lines}<p><button type="button" data-pay>pay ${xmr(goods.price)} XMR</button></p><div class="qbar" hidden><i></i></div>`;
  order.showModal();
}

function pay(): void {
  if (!current) return;
  const { goods, button } = current;
  if (balance() < goods.price) { openOrder(goods, button); return; }
  const bar = $('#oBody .qbar');
  $<HTMLButtonElement>('#oBody [data-pay]').disabled = true;
  bar.hidden = false;
  run($('i', bar), 1800, () => {
    // closing the window cancels the order
    if (!order.open || current?.goods !== goods) return;
    spend(goods.price);
    goods.bought = true;
    if (goods.key) keep(goods.key);
    button.textContent = 'download';
    $('#oBody').innerHTML = `<p class="g">paid. 10/10 confirmations.</p><p>${esc(goods.gets)}</p><p><button type="button" data-get>download</button></p><p class="dim">wallet: ${xmr(balance())} XMR. no refunds, no deletions.</p>`;
    refresh();
    if (goods.secret && found().size === SECRETS.length - 1) waiting = goods.secret;
    else if (goods.secret) celebrate(goods.secret);
  });
}
order.addEventListener('close', () => {
  current = null;
  const secret = waiting;
  waiting = null;
  if (secret) celebrate(secret);
});

/* ---------- admin panel ---------- */
/** Returns false for guests. */
export function openAdmin(): boolean {
  if (!isAdmin()) return false;
  $('#adm').scrollIntoView({ block: 'center', behavior: reduceMotion ? 'instant' : 'smooth' });
  return true;
}

const TASKS: Record<string, string> = {
  delete: '<span class="r">error: DELETE is not implemented. see ticket OVS-1 (opened 2021, assignee: vacant). queue is now 48,212, including yours.</span>',
  export: '<span class="g">export finished. it was already on this page.</span>',
};
$('#adm').addEventListener('click', (e) => {
  const task = closest<HTMLButtonElement>(e, 'button[data-task]');
  if (!task) return;
  const bar = $('#admBar'), message = $('#admMsg'), buttons = $$<HTMLButtonElement>('button[data-task]');
  for (const b of buttons) b.disabled = true;
  message.textContent = '';
  bar.hidden = false;
  run($('i', bar), 2200, () => {
    message.innerHTML = TASKS[task.dataset.task ?? ''] ?? '';
    for (const b of buttons) b.disabled = false;
  });
});

$('#hrForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const { right, answer } = accuse($<HTMLInputElement>('#hrName').value);
  const message = $('#hrMsg');
  message.className = right ? 'g' : 'r';
  message.textContent = answer;
  if (!right) return;
  celebrate('insider');
  refresh();
});

document.addEventListener('click', (e) => {
  const get = closest<HTMLButtonElement>(e, '[data-get]');
  if (get && current) void download(current.goods.file, current.goods.person, get);
  else if (closest(e, '[data-wallet]')) { e.preventDefault(); order.close(); openWallet(); }
  else if (closest(e, '[data-pay]')) pay();
  else if (closest(e, '[data-staff]')) { order.close(); $('#ciso').scrollIntoView({ block: 'center', behavior: reduceMotion ? 'instant' : 'smooth' }); }
  else if (closest(e, '[data-logout]')) logOut(); // the link then leads back to the landing page
});
$('#oClose').addEventListener('click', () => order.close());
$('#wClose').addEventListener('click', () => wallet.close());
for (const d of [order, wallet]) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });

export function mountDesk(): void {
  openToken();
  refresh();
  onCookieEdit(refresh);
}
export { refresh as refreshDesk };
