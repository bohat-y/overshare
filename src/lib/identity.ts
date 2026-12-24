/** Invented paperwork for invented people. The same seed always gives the same details. */
import { pick, rng } from './math';

export interface Identity {
  seed: number;
  name: string;
  document: string;
  country: string;
  number: string;
  born: string;
  address: string;
  /** Selfie from the demo, as a data URL. Kept in memory only. */
  photo?: string;
}

/** Two-letter code, and the code printed in the machine-readable zone of a passport. */
export const COUNTRIES: Record<string, readonly [short: string, passport: string]> = {
  Nauru: ['NR', 'NRU'], Tuvalu: ['TV', 'TUV'], Liechtenstein: ['LI', 'LIE'],
  'United Kingdom': ['GB', 'GBR'], Germany: ['DE', 'D'], 'United States': ['US', 'USA'], Brazil: ['BR', 'BRA'],
};

const HOMES = [
  ['Yaren', 'Nauru'], ['Aiwo', 'Nauru'], ['Funafuti', 'Tuvalu'], ['Vaiaku', 'Tuvalu'], ['Vaduz', 'Liechtenstein'], ['Schaan', 'Liechtenstein'],
] as const;
/** The towns are real, so the streets are ones no town has: a card must never point at someone's actual home. */
const STREETS = ['Selfie Street', 'Consent Avenue', 'Cookie Lane', 'Retention Road', 'Metadata Mews', 'Liveness Lane', 'Biometric Boulevard', 'Checkbox Close'] as const;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

interface Options { document?: string; country?: string; tail?: string; town?: string }

/** `tail` fixes the last four digits of the document number, `town` replaces the invented home town. */
export function identity(seed: number, name: string, { document = 'Passport', country = 'Nauru', tail, town }: Options = {}): Identity {
  const r = rng(seed ^ 0x1d);
  const digits = (n: number): string => Array.from({ length: n }, () => Math.floor(r() * 10)).join('');
  const number = `${pick(r, [...'CEHKLXZ'])}${digits(3)}${tail ?? digits(4)}`;
  const born = `${String(1 + Math.floor(r() * 28)).padStart(2, '0')} ${pick(r, MONTHS)} ${1968 + Math.floor(r() * 36)}`;
  const street = `${1 + Math.floor(r() * 140)} ${pick(r, STREETS)}`;
  return { seed, name, document, country, number, born, address: `${street}, ${town ?? pick(r, HOMES).join(', ')}` };
}
