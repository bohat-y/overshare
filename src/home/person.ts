/** Who the visitor becomes. The demo, the lookup, the server room and the market all derive them from the first name. */
import { store } from '../lib/dom';
import { COUNTRIES, identity, type Identity } from '../lib/identity';
import { hash, pick, rng } from '../lib/math';

const SURNAMES = ['Moran', 'Kowalski', 'Haddad', 'Lindqvist', 'Okafor', 'Silva', 'Tanaka', 'Dubois'] as const;

export const personSeed = (name: string): number => hash(`you-${name.toLowerCase()}`);
export const personSurname = (name: string): string => pick(rng(personSeed(name) + 7), SURNAMES);

/** The person on the sample passport. They stand in the server room until a visitor takes over. */
export const SAMPLE: Identity = {
  seed: hash('ext-alex'), name: 'Alex Kowalski', document: 'Passport', country: 'Liechtenstein',
  number: 'X4471023', born: '14 MAR 1991', address: '14 Selfie Street, Vaduz, Liechtenstein',
};

/* ---------- the visitor, once we know their name ---------- */
export interface Visitor { name: string; surname?: string; document: string; country: string; town?: string }
/** `tiny` is the 18 px version the market shows. */
export interface Photo { full: string; tiny: string }

const KEY = 'ovr-person', PICTURE = 'ovr-px';
const toIdentity = ({ name, surname, document, country, town }: Visitor): Identity =>
  identity(personSeed(name), `${name} ${surname ?? personSurname(name)}`, { document, country, tail: String(hash(name)).slice(-4), ...(town ? { town } : {}) });

function remembered(): Visitor | null {
  try {
    const v = JSON.parse(store.get('session', KEY) ?? 'null') as Partial<Visitor> | null;
    const ok = typeof v?.name === 'string' && typeof v.document === 'string' && typeof v.country === 'string' && v.country in COUNTRIES;
    if (!ok) return null;
    const extra = { ...(typeof v.town === 'string' ? { town: v.town } : {}), ...(typeof v.surname === 'string' ? { surname: v.surname } : {}) };
    return { name: v.name!, document: v.document!, country: v.country!, ...extra };
  } catch {
    return null;
  }
}

let visitor = remembered();
let person = visitor ? toIdentity(visitor) : SAMPLE;
const listeners = new Set<(who: Identity) => void>();

export const currentVisitor = (): Visitor | null => visitor;
export const currentPerson = (): Identity => person;
export const visitorPicture = (): string | null => store.get('session', PICTURE);
export const onPerson = (fn: (who: Identity) => void): void => { listeners.add(fn); };

/** Details are remembered until the tab is closed. The photo stays in memory, apart from its 18 px version. */
export function setVisitor(next: Visitor, photo: Photo | null): void {
  visitor = next;
  person = { ...toIdentity(next), ...(photo ? { photo: photo.full } : {}) };
  store.set('session', KEY, JSON.stringify(next));
  store.set('session', PICTURE, photo?.tiny ?? '');
  for (const fn of listeners) fn(person);
}

export function forgetVisitor(): void {
  store.remove('session', KEY);
  store.remove('session', PICTURE);
}

/** Someone looked themselves up. If they already did the demo under that name, their document and photo stay. */
export function recognise(name: string, surname: string | undefined, town: string | undefined): Identity {
  const same = (a: string | undefined, b: string | undefined): boolean => a?.toLowerCase() === b?.toLowerCase();
  if (!visitor || !same(visitor.name, name) || (surname && !same(visitor.surname ?? personSurname(name), surname))) {
    setVisitor({ name, document: 'Passport', country: 'Nauru', ...(surname ? { surname } : {}), ...(town ? { town } : {}) }, null);
  }
  return person;
}
