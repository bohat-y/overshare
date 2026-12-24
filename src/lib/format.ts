export const fmt = (n: number): string => Math.round(n).toLocaleString('en-US');

/** Signed dollars with a real minus sign. */
export const money = (n: number, digits = 2): string =>
  (n < 0 ? '−$' : '$') +
  Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
