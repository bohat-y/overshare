export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = matchMedia('(hover:hover) and (pointer:fine)').matches;

/** Delay that shortens itself when the visitor asked for less motion. */
export const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, reduceMotion ? Math.min(ms, 250) : ms));

/** Animates the number inside an element's text, keeping its prefix and suffix. */
export function countUp(el: HTMLElement, duration = 1400): void {
  const final = el.dataset.final ?? el.textContent ?? '';
  el.dataset.final = final;
  const match = /^([^\d]*?)(\d[\d,]*(?:\.\d+)?)(.*)$/s.exec(final);
  if (!match || reduceMotion) {
    el.textContent = final;
    return;
  }
  const [, prefix = '', num = '0', suffix = ''] = match;
  const digits = num.split('.')[1]?.length ?? 0;
  const grouped = num.includes(',');
  const value = parseFloat(num.replaceAll(',', ''));
  const format = (x: number): string =>
    grouped
      ? x.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
      : x.toFixed(digits);
  const start = performance.now();
  const step = (now: number): void => {
    const k = Math.min(1, Math.max(0, (now - start) / duration));
    el.textContent = k < 1 ? prefix + format(value * (1 - 2 ** (-10 * k))) + suffix : final;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
