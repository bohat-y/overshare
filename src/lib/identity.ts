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

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

/** Placeholder towns and postcodes that are not in use, so a card can never point at a real home. */
const STREETS: Record<string, (house: number) => string> = {
  'United Kingdom': (n) => `${n} Lorem Road, Exampleton ZZ4 7QQ`,
  Germany: (n) => `Beispielweg ${n}, 00000 Musterstadt`,
  'United States': (n) => `${n} Sample Avenue, Anytown, ZZ 00000`,
  Brazil: (n) => `Rua Exemplo ${n}, Cidade Modelo 00000-000`,
};
const elsewhere = (n: number): string => `${n} Placeholder Street, Elsewhere City`;

interface Options { document?: string; country?: string; tail?: string }

/** `tail` fixes the last four digits of the document number. */
export function identity(seed: number, name: string, { document = 'Passport', country = 'Republic of Elsewhere', tail }: Options = {}): Identity {
  const r = rng(seed ^ 0x1d);
  const digits = (n: number): string => Array.from({ length: n }, () => Math.floor(r() * 10)).join('');
  const number = `${pick(r, [...'CEHKLXZ'])}${digits(3)}${tail ?? digits(4)}`;
  const born = `${String(1 + Math.floor(r() * 28)).padStart(2, '0')} ${pick(r, MONTHS)} ${1968 + Math.floor(r() * 36)}`;
  return { seed, name, document, country, number, born, address: (STREETS[country] ?? elsewhere)(1 + Math.floor(r() * 140)) };
}
