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
export interface Visitor { name: string; document: string; country: string; town?: string }
/** `tiny` is the 18 px version the market shows. */
export interface Photo { full: string; tiny: string }

const KEY = 'ovr-person', PICTURE = 'ovr-px';
const toIdentity = ({ name, document, country, town }: Visitor): Identity =>
  identity(personSeed(name), `${name} ${personSurname(name)}`, { document, country, tail: String(hash(name)).slice(-4), ...(town ? { town } : {}) });

function remembered(): Visitor | null {
  try {
    const v = JSON.parse(store.get('local', KEY) ?? 'null') as Partial<Visitor> | null;
    const ok = typeof v?.name === 'string' && typeof v.document === 'string' && typeof v.country === 'string' && v.country in COUNTRIES;
    return ok ? { name: v.name!, document: v.document!, country: v.country!, ...(typeof v.town === 'string' ? { town: v.town } : {}) } : null;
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

/** Details are remembered on this device. The photo stays in memory, apart from its 18 px version. */
export function setVisitor(next: Visitor, photo: Photo | null): void {
  visitor = next;
  person = { ...toIdentity(next), ...(photo ? { photo: photo.full } : {}) };
  store.set('local', KEY, JSON.stringify(next));
  store.set('session', PICTURE, photo?.tiny ?? '');
  for (const fn of listeners) fn(person);
}

/** Someone typed a name into the lookup. If they already did the demo, their document and photo stay. */
export function recognise(name: string, town: string | undefined): Identity {
  if (visitor?.name.toLowerCase() !== name.toLowerCase()) setVisitor({ name, document: 'Passport', country: 'Nauru', ...(town ? { town } : {}) }, null);
  return person;
}
