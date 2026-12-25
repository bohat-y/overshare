/**
 * The treasure hunt on the dump page. The clues are spread over the console, the network tab, robots.txt, old logs,
 * the login token and the files for sale, among a lot of invented tracking.
 * It all happens in the visitor's own browser: the wallet is made up and its phrase cannot open a real one.
 */
import { clearCookies } from '../lib/cookies';
import { forgetVisitor } from '../home/person';
import { store } from '../lib/dom';
import { hash } from '../lib/math';
import { STAFF, type Employee } from '../lib/staff';
import { claims, reissue } from './token';

export type Secret = 'wallet' | 'admin' | 'dump' | 'insider';
export const SECRETS: readonly Secret[] = ['wallet', 'admin', 'dump', 'insider'];

const GATE = 'ovr-gate', FOUND = 'ovr-found', BOUGHT = 'ovr-bought';
const TREASURY = { sub: 'overshare_treasury', xmr: 418.2 };
// only checksums here: the answers are where they belong, in the evidence
const PHRASE = 653563217, INSIDER = 329790366;

const list = (key: string): string[] => (store.get('session', key) ?? '').split(',').filter(Boolean);
const add = (key: string, value: string): void => store.set('session', key, [...new Set([...list(key), value])].join(','));

/** A real log out: the visitor is forgotten, next time there is a queue again, and the hunt starts over. */
export function logOut(): void {
  for (const prefix of ['ovr_', '_ovr_']) clearCookies(prefix);
  for (const key of [GATE, FOUND, BOUGHT]) store.remove('session', key);
  forgetVisitor();
}

export const passedGate = (): boolean => store.get('session', GATE) === '1';
export const passGate = (): void => store.set('session', GATE, '1');

export const userName = (): string => claims().sub.slice(0, 24) || 'nobody';
export const isAdmin = (): boolean => /^(admin|root|superuser)$/i.test(claims().role);
export const balance = (): number => claims().xmr;
export const spend = (xmr: number): void => reissue({ xmr: balance() - xmr });

/** What this visitor already paid for, so it can be downloaded again. */
export const bought = (key: string): boolean => list(BOUGHT).includes(key);
export const keep = (key: string): void => add(BOUGHT, key);

/** Restores the wallet from a phrase. Returns what went wrong, or null when it worked. */
export function restoreWallet(input: string): string | null {
  const words = input.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.length !== 12) return `that is ${words.length} word${words.length === 1 ? '' : 's'}. a phrase has 12.`;
  if (hash(words.join(' ')) !== PHRASE) return 'checksum failed. right words, wrong order? or just wrong.';
  // the token may have been spent, broken or replaced since, so look at the account and not at what was found
  if (claims().sub !== TREASURY.sub || balance() <= 0) reissue({ sub: TREASURY.sub, xmr: Math.max(balance(), TREASURY.xmr) });
  return null;
}

/** Whoever sells the company's own breaches. */
export const insider = (): Employee | undefined => STAFF.find((s) => hash(s.who.number) === INSIDER);

/** Checks an accusation: a name, part of a name or a badge number. */
export function accuse(input: string): { right: boolean; answer: string } {
  const said = input.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const matches = STAFF.filter(({ who }) => {
    const name = who.name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    return said === who.number.toLowerCase() || said === name || name.split(' ').includes(said);
  });
  const [person] = matches;
  if (!person) return { right: false, answer: 'nobody by that name works here. we would know. we have everyone.' };
  if (matches.length > 1) return { right: false, answer: `we have ${matches.length} of those. be specific.` };
  if (person !== insider()) return { right: false, answer: `${person.who.name} has an alibi: on camera all night. everyone is on camera all night. try again.` };
  return { right: true, answer: `correct. ${person.who.name}, ${person.role}, wrote the breach notice first and the breach second. HR has responded with a promotion.` };
}

export const found = (): Set<Secret> => new Set(list(FOUND).filter((s): s is Secret => (SECRETS as readonly string[]).includes(s)));

/** Returns true the first time a secret is found. */
export function discover(secret: Secret): boolean {
  if (found().has(secret)) return false;
  add(FOUND, secret);
  return true;
}
