/**
 * The treasure hunt on the dump page. Clues are in the cookies, the console, robots.txt and a "leaked" log.
 * It all happens in the visitor's own browser: the wallet is made up and its phrase cannot open a real one.
 */
import { clearCookie, readCookie, writeCookie } from '../lib/cookies';
import { store } from '../lib/dom';
import { hash } from '../lib/math';
import { STAFF } from '../lib/staff';

export type Secret = 'wallet' | 'admin' | 'dump';
export const SECRETS: readonly Secret[] = ['wallet', 'admin', 'dump'];

const GUEST = { ovr_session: 'guest_4471', ovr_role: 'guest', ovr_balance: '0.0000', ovr_debug: '/logs/prod-log.txt' } as const;
type Jar = keyof typeof GUEST;
const GATE = 'ovr-gate', FOUND = 'ovr-found';
const TREASURY = 418.2;
const PHRASE = 653563217; // the words themselves are in the log, where they belong

const read = (name: Jar): string => readCookie(name) ?? GUEST[name];

/** Hands out the guest cookies, without touching any the visitor already has. */
export function openSession(): void {
  for (const [name, value] of Object.entries(GUEST)) if (readCookie(name) === null) writeCookie(name, value);
}

/** A real log out: next time there is a queue again, and the hunt starts over. */
export function logOut(): void {
  for (const name of Object.keys(GUEST)) clearCookie(name);
  store.remove('session', GATE);
  store.remove('session', FOUND);
}

export const passedGate = (): boolean => store.get('session', GATE) === '1';
export const passGate = (): void => store.set('session', GATE, '1');

export const userName = (): string => read('ovr_session').slice(0, 24) || GUEST.ovr_session;
export const isAdmin = (): boolean => /^(admin|root|superuser)$/i.test(read('ovr_role'));

/** The way in without developer tools: any password from the staff dump works. */
export function signIn(password: string): boolean {
  const ok = STAFF.some((s) => s.password === password.trim());
  if (ok) writeCookie('ovr_role', 'admin');
  return ok;
}

/** Whatever the cookie says. Checking it would take a security team. */
export function balance(): number {
  const n = Number(read('ovr_balance'));
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), 1e9) : 0;
}
/** Adds to the wallet, or takes from it. */
export const move = (xmr: number): void => writeCookie('ovr_balance', Math.max(0, balance() + xmr).toFixed(4));

/** Restores the wallet from a phrase. Returns what went wrong, or null when it worked. */
export function restoreWallet(input: string): string | null {
  const words = input.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.length !== 12) return `that is ${words.length} word${words.length === 1 ? '' : 's'}. a phrase has 12.`;
  if (hash(words.join(' ')) !== PHRASE) return 'checksum failed. that is not a wallet we know.';
  if (!found().has('wallet')) {
    move(TREASURY);
    writeCookie('ovr_session', 'overshare_treasury');
  }
  return null;
}

export const found = (): Set<Secret> => new Set((store.get('session', FOUND) ?? '').split(',').filter((s): s is Secret => (SECRETS as readonly string[]).includes(s)));

/** Returns true the first time a secret is found. */
export function discover(secret: Secret): boolean {
  const all = found();
  if (all.has(secret)) return false;
  store.set('session', FOUND, [...all, secret].join(','));
  return true;
}

/** For whoever opens the developer tools. */
export function leakToConsole(): void {
  const tag = ['%c[overshare-api]%c', 'color:#ff5a1f;font-weight:bold', 'color:inherit'] as const;
  console.log(`${tag[0]} WARN  debug=true in production. log file: see cookie ovr_debug`, tag[1], tag[2]);
  console.log(`${tag[0]} INFO  cookie ovr_role=${isAdmin() ? 'admin' : 'guest'} accepted without checking`, tag[1], tag[2]);
}
