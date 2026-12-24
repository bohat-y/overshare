/** Who the visitor becomes. The demo, the server room and the market page all derive them from the first name. */
import { store } from '../lib/dom';
import { identity, type Identity } from '../lib/identity';
import { hash, pick, rng } from '../lib/math';

const SURNAMES = ['Moran', 'Kowalski', 'Haddad', 'Lindqvist', 'Okafor', 'Silva', 'Tanaka', 'Dubois'] as const;

export const personSeed = (name: string): number => hash(`you-${name.toLowerCase()}`);
export const personSurname = (name: string): string => pick(rng(personSeed(name) + 7), SURNAMES);
/** Last digits of the document number, as the market lists them. */
export const personTail = (name: string): string => String(hash(name)).slice(-4);

/** The person on the sample passport. They stand in the server room until someone finishes the demo. */
export const SAMPLE: Identity = {
  seed: hash('ext-alex'), name: 'Alex Kowalski', document: 'Passport', country: 'Republic of Elsewhere',
  number: 'X4471023', born: '14 MAR 1991', address: '14 Placeholder Street, Elsewhere City',
};

/* ---------- whoever finished the demo last ---------- */
interface Verified { name: string; document: string; country: string }
const KEY = 'ovr-person';
const toIdentity = ({ name, document, country }: Verified): Identity =>
  identity(personSeed(name), `${name} ${personSurname(name)}`, { document, country, tail: personTail(name) });

function remembered(): Identity {
  try {
    const saved = JSON.parse(store.get('local', KEY) ?? 'null') as Partial<Verified> | null;
    if (typeof saved?.name === 'string' && typeof saved.document === 'string' && typeof saved.country === 'string') return toIdentity(saved as Verified);
  } catch {
    /* not ours */
  }
  return SAMPLE;
}

let visitor: Identity = remembered();
const listeners = new Set<(who: Identity) => void>();
export const currentVisitor = (): Identity => visitor;
export const onVisitor = (fn: (who: Identity) => void): void => { listeners.add(fn); };

/** The photo stays in memory; only the typed details are remembered on this device. */
export function verified(who: Verified, photo: string | null): void {
  store.set('local', KEY, JSON.stringify(who));
  visitor = { ...toIdentity(who), ...(photo ? { photo } : {}) };
  for (const fn of listeners) fn(visitor);
}
