/** Invented people for the market's tables. The tables show them redacted, the files in full. */
import { identity, type Identity } from '../lib/identity';
import { pick, rng, type Rng } from '../lib/math';

export const FIRST = ['Maria', 'James', 'Aisha', 'Chen', 'Lukas', 'Sofia', 'Daniel', 'Priya', 'Omar', 'Emma', 'Kenji', 'Lucia', 'Noah', 'Fatima', 'Ivan', 'Grace'] as const;
export const LAST = ['Kowalski', 'Haddad', 'Nguyen', 'Silva', 'Okafor', 'Lindqvist', 'Moreau', 'Tanaka', 'Rossi', 'Dubois', 'Patel', 'Fischer'] as const;
const COUNTRIES = ['DE', 'US', 'GB', 'FR', 'BR', 'IN', 'PL', 'ES', 'NG', 'JP', 'SE', 'IT', 'NR', 'TV', 'LI'] as const;

export interface Person {
  who: Identity;
  /** Two-letter code. */
  country: string;
  /** Selfie to use instead of a generated face, as a data URL. */
  picture?: string | null;
}

/** The same seed always gives the same person. `r` carries on where their details stopped. */
export function stranger(seed: number): Person & { r: Rng } {
  const r = rng(seed);
  const name = `${pick(r, FIRST)} ${pick(r, LAST)}`;
  return { r, country: pick(r, COUNTRIES), who: identity(seed, name, { document: pick(r, ['Passport', 'Driving licence', 'ID card']) }) };
}

const cover = (s: string): string => s.slice(0, 2) + '*'.repeat(Math.max(3, s.length - 2));
export const hideName = (name: string): string => {
  const cut = name.lastIndexOf(' ');
  return `${cover(name.slice(0, cut))} ${cover(name.slice(cut + 1))}`;
};
export const hideBirth = (born: string): string => `${born.slice(-4, -1)}*-**-${born.slice(0, 2)}`;
export const hideDocument = ({ document, number }: Identity): string =>
  `${document === 'Passport' ? 'PASS' : document.startsWith('Driv') ? 'DL' : 'ID'} ****${number.slice(-4)}`;
