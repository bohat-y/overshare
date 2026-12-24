/** Who the visitor becomes. The demo and the market page both derive them from the first name. */
import { hash, pick, rng } from '../lib/math';

const SURNAMES = ['Moran', 'Kowalski', 'Haddad', 'Lindqvist', 'Okafor', 'Silva', 'Tanaka', 'Dubois'] as const;

export const personSeed = (name: string): number => hash(`you-${name.toLowerCase()}`);
export const personSurname = (name: string): string => pick(rng(personSeed(name) + 7), SURNAMES);
