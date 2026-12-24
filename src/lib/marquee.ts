/** Endless strips. Repeats the items until the strip is always covered, then moves by exactly one set. */
import { reduceMotion } from './motion';

export function mountMarquee(track: HTMLElement): void {
  const strip = track.parentElement, set = [...track.children];
  const first = set[0], last = set.at(-1);
  if (reduceMotion || !strip || !first || !last) return;
  let sets = 1;
  const fit = (): void => {
    // differences between positions, so it does not matter how far the strip has moved
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const width = last.getBoundingClientRect().right - first.getBoundingClientRect().left + gap;
    if (width <= gap) return;
    for (const needed = Math.ceil(strip.clientWidth / width) + 1; sets < needed; sets++) {
      for (const item of set) {
        const copy = item.cloneNode(true) as Element;
        copy.setAttribute('aria-hidden', 'true');
        track.append(copy);
      }
    }
    track.style.setProperty('--set', `${width}px`);
  };
  // the track itself changes size when the web font arrives
  const sized = new ResizeObserver(fit);
  sized.observe(strip);
  sized.observe(track);
}
