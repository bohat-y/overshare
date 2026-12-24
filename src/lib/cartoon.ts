/** Flat cartoon face. Shown when the browser cannot render the 3D portraits. */
import { pick, rng } from './math';

const SKIN = [['#f7d7bd', '#e7b693'], ['#eebf98', '#d6a075'], ['#d49a6a', '#b57b4e'], ['#a8693f', '#87522f'], ['#744526', '#58331b'], ['#f3c99f', '#dcaa7c']] as const;
const HAIR = ['#1f1512', '#4a2c1a', '#8a4b22', '#d9a441', '#cfc8c2', '#2b2f3a', '#6b2a16'] as const;
const BACK = ['#ffe1d6', '#efeae6', '#fff0c2', '#dfe7f7', '#ffd9e6', '#f2e6da'] as const;
const SHIRT = ['#1f2a44', '#ff5a1f', '#2b2b2b', '#d9d2cb', '#5a6b8c', '#7a2e1c', '#e9b949'] as const;

export function cartoonFace(seed: number): string {
  const r = rng(seed);
  const [skin, shade] = pick(r, SKIN);
  const hair = pick(r, HAIR), back = pick(r, BACK), shirt = pick(r, SHIRT);
  const long = r() < 0.3, id = `cl${seed}`;
  const behind = long ? `<path d="M28 58C25 26 45 15 60 15s36 11 32 43l5 44H23z" fill="${hair}"/>` : '';
  const front = pick(r, [
    `<path d="M31 52C29 29 45 20 61 20s30 10 28 32c-6-11-15-16-28-15-14-1-23 4-30 15z" fill="${hair}"/>`,
    `<path d="M31 50c3-21 18-28 33-26s25 12 25 26c-14-8-38-10-58 0z" fill="${hair}"/>`,
    `<circle cx="60" cy="17" r="11" fill="${hair}"/><path d="M31 52C29 30 45 22 61 22s30 9 28 30c-6-10-16-15-28-14-13-1-23 4-30 14z" fill="${hair}"/>`,
  ]);
  const mouth = pick(r, ['<path d="M51 79q9 7 18 0" fill="none"/>', '<path d="M53 81h14" fill="none"/>']);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120" aria-hidden="true" preserveAspectRatio="xMidYMid slice"><rect width="120" height="120" fill="${back}"/>${behind}` +
    `<path d="M12 120c4-26 24-36 48-36s44 10 48 36z" fill="${shirt}"/><path d="M50 70h20v16q-10 7-20 0z" fill="${shade}"/>` +
    `<circle cx="31" cy="60" r="7" fill="${skin}"/><circle cx="89" cy="60" r="7" fill="${shade}"/>` +
    `<clipPath id="${id}"><ellipse cx="60" cy="57" rx="29" ry="33"/></clipPath><ellipse cx="60" cy="57" rx="29" ry="33" fill="${skin}"/>` +
    `<g clip-path="url(#${id})"><ellipse cx="86" cy="64" rx="20" ry="42" fill="${shade}" opacity=".55"/></g>${front}` +
    `<g fill="#1f1512" stroke="#1f1512" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="49" cy="59" r="3.2"/><circle cx="71" cy="59" r="3.2"/>` +
    `<path d="M43 49.5q5-2.5 10-1M67 48.5q5-1.5 10 1" fill="none"/><path d="M60 62q-3.5 8 1 9" fill="none"/>${mouth}</g></svg>`
  );
}

export const cartoonUrl = (seed: number): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cartoonFace(seed))}`;
