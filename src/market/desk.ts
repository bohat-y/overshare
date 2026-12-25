/** Everything on the dump page that involves money or access: the wallet, orders, the admin panel and the final prize. */
import { currentPerson, currentVisitor, visitorPicture } from '../home/person';
import { onCookieEdit } from '../lib/cookies';
import { $, $$, closest, esc } from '../lib/dom';
import { faceUrl } from '../lib/faces';
import { reduceMotion } from '../lib/motion';
import { balance, discover, found, isAdmin, logOut, move, openSession, restoreWallet, SECRETS, signIn, userName, type Secret } from './secrets';

export interface Goods {
  item: string;
  /** Price in XMR. */
  price: number;
  /** What the buyer finds in the box. */
  gets: string;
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

/* ---------- account bar, admin panel and the staff list follow the cookies ---------- */
function refresh(): void {
  $('#who').textContent = userName();
  $('#bal').textContent = xmr(balance());
  $('#wBal').textContent = xmr(balance());
  const admin = isAdmin();
  $('#adm').hidden = !admin;
  $('#admN').textContent = admin ? '(1)' : '(0)';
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
  $('#oBody').innerHTML = `<p class="g">you found our wallet, our admin panel and our biggest breach.</p>
    <p>that is three more problems than our last four security chiefs found. the job is yours, starting yesterday.</p>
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

/* ---------- orders ---------- */
let current: { goods: Goods; button: HTMLButtonElement } | null = null;

export function openOrder(goods: Goods, button: HTMLButtonElement): void {
  current = { goods, button };
  const have = balance();
  $('#oT').textContent = `Order #${Math.floor(1e5 + Math.random() * 9e5)}`;
  const lines = `<table class="kv"><tr><td>item</td><td>${esc(goods.item)}</td></tr><tr><td>price</td><td class="mono">${xmr(goods.price)} XMR</td></tr><tr><td>wallet</td><td class="mono">${xmr(have)} XMR</td></tr></table>`;
  $('#oBody').innerHTML = have <= 0
    ? '<p class="r">ERROR: escrow service unavailable.</p><p>direct payment only. your <button type="button" class="lnk" data-wallet>wallet</button> is empty.</p>'
    : have < goods.price
      ? `${lines}<p class="r">insufficient funds: ${xmr(goods.price - have)} XMR short.</p><p class="dim">your balance is kept in your own browser. we trust you.</p>`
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
    move(-goods.price);
    button.textContent = 'bought';
    button.disabled = true;
    $('#oBody').innerHTML = `<p class="g">paid. 10/10 confirmations.</p><p>${esc(goods.gets)}</p><p class="dim">wallet: ${xmr(balance())} XMR. no refunds, no deletions.</p>`;
    refresh();
    if (goods.secret) setTimeout(() => celebrate(goods.secret!), found().size === SECRETS.length - 1 ? 2600 : 0);
  });
}
order.addEventListener('close', () => { current = null; });

/* ---------- admin panel ---------- */
export function openAdmin(): void {
  if (isAdmin()) { showPanel(); return; }
  $('#oT').textContent = 'Admin login';
  $('#oBody').innerHTML = `<form id="aForm"><p><label for="aPass">staff password</label> <input type="text" id="aPass" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="aMsg"> <button type="submit">log in</button></p>
    <p class="r" id="aMsg" role="status"></p><p class="dim">pretend login: never type a real password here. your cookie says you are a guest.</p></form>`;
  $('#aForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signIn($<HTMLInputElement>('#aPass').value)) {
      $('#aMsg').textContent = 'wrong password. most of ours are public by now, so keep trying.';
      return;
    }
    order.close();
    refresh();
    if (!order.open) showPanel();
  });
  order.showModal();
}
const showPanel = (): void => $('#adm').scrollIntoView({ block: 'center', behavior: reduceMotion ? 'instant' : 'smooth' });

const TASKS: Record<string, () => string> = {
  delete: () => '<span class="r">error: DELETE is not implemented. see ticket OVS-1 (opened 2021, assignee: vacant). queue is now 48,212, including yours.</span>',
  export: () => '<span class="g">export finished. it was already on this page.</span>',
  mint: () => {
    move(2000);
    refresh();
    return '<span class="g">2,000 XMR added to your wallet. accounting has booked it as revenue.</span>';
  },
};
$('#adm').addEventListener('click', (e) => {
  const task = closest<HTMLButtonElement>(e, 'button[data-task]');
  if (!task) return;
  const bar = $('#admBar'), message = $('#admMsg'), buttons = $$<HTMLButtonElement>('button', $('#adm'));
  for (const b of buttons) b.disabled = true;
  message.textContent = '';
  bar.hidden = false;
  run($('i', bar), 2200, () => {
    message.innerHTML = TASKS[task.dataset.task ?? '']?.() ?? '';
    for (const b of buttons) b.disabled = false;
  });
});

document.addEventListener('click', (e) => {
  if (closest(e, '[data-wallet]')) { e.preventDefault(); order.close(); openWallet(); }
  else if (closest(e, '[data-pay]')) pay();
  else if (closest(e, '[data-staff]')) { order.close(); $('#ciso').scrollIntoView({ block: 'center', behavior: reduceMotion ? 'instant' : 'smooth' }); }
  else if (closest(e, '[data-logout]')) logOut(); // the link then leads back to the landing page
});
$('#oClose').addEventListener('click', () => order.close());
$('#wClose').addEventListener('click', () => wallet.close());
for (const d of [order, wallet]) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });

export function mountDesk(): void {
  openSession();
  refresh();
  onCookieEdit(refresh);
}
export { refresh as refreshDesk };
