/** The login token on the dump page: shaped like a JWT, but nobody checks the signature. Whoever edits it is who they say they are. */
import { readCookie, writeCookie } from '../lib/cookies';

export interface Claims { sub: string; role: string; xmr: number; build: string }

const COOKIE = 'ovr_token';
const GUEST: Claims = { sub: 'guest_4471', role: 'guest', xmr: 0, build: 'r4471' };

const encode = (text: string): string =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const decode = (part: string): string =>
  new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(part.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)));

function section(part: string | undefined, what: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(decode(part ?? ''));
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    /* reported below */
  }
  throw new Error(`${what} is not base64url json`);
}

function parse(raw: string): Claims {
  const parts = raw.replace(/^"|"$/g, '').replaceAll('%3D', '=').split('.');
  if (parts.length !== 2 && parts.length !== 3) throw new Error(`expected 3 parts, got ${parts.length}`);
  const { alg } = section(parts[0], 'header');
  if (String(alg).toLowerCase() !== 'none') throw new Error(`alg=${String(alg)} needs the key, and nobody can find the key`);
  const { sub = GUEST.sub, role = GUEST.role, xmr = 0, build = GUEST.build } = section(parts[1], 'payload');
  const coins = typeof xmr === 'string' ? Number(xmr || NaN) : xmr;
  if (typeof coins !== 'number' || !Number.isFinite(coins)) throw new Error('xmr is not a number');
  if (typeof sub !== 'string' || typeof role !== 'string') throw new Error('sub and role must be text');
  return { sub, role, xmr: Math.min(Math.max(coins, 0), 1e9), build: String(build) };
}

let seen: string | null = null;
let known = GUEST;
let problem = '';

/** Whatever the token says. One that makes no sense counts as a guest, and the console says why. */
export function claims(): Claims {
  const raw = readCookie(COOKIE);
  if (raw === null) return GUEST;
  if (raw === seen) return known;
  const first = seen === null;
  seen = raw;
  problem = '';
  try {
    known = parse(raw);
  } catch (e) {
    known = GUEST;
    problem = e instanceof Error ? e.message : 'unreadable';
  }
  if (problem) console.warn(verdict());
  else if (!first) console.log(verdict());
  return known;
}
export const verdict = (): string =>
  problem ? `[auth] token rejected: ${problem}. continuing as guest` : `[auth] token accepted alg=none sub=${known.sub} role=${known.role}`;

export function reissue(change: Partial<Claims>): void {
  const next = { ...claims(), ...change };
  problem = '';
  known = { ...next, xmr: Math.round(Math.max(0, next.xmr) * 1e4) / 1e4 };
  seen = [encode('{"alg":"none","typ":"JWT"}'), encode(JSON.stringify(known)), encode('nobody checks this part')].join('.');
  writeCookie(COOKIE, seen);
}

/** Gives a new visitor a guest token. One that is already there stays, however odd it looks. */
export function openToken(): void {
  if (readCookie(COOKIE) === null) reissue(GUEST);
}
