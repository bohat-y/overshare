/** "Keep" in the headline does what it says, every time it is pressed. */
import { $ } from '../lib/dom';
import { reduceMotion } from '../lib/motion';

const NOTES = [
  'Copy saved.', 'Another copy saved.', 'Copy 3. Just in case.', 'Shared with 312 partners.',
  'Listed at $14.00.', 'Price raised. You seem popular.', 'There is no undo.',
] as const;
const STAY = 2200;

export function mountKeep(): void {
  const word = $('#keep'), note = $('#kept');
  const text = word.textContent;
  let copies = 0, timer = 0;

  word.addEventListener('click', () => {
    note.textContent = NOTES[copies++] ?? `Copy ${copies} saved.`;
    const at = word.getBoundingClientRect(), from = note.parentElement!.getBoundingClientRect();
    note.style.left = `${at.left - from.left}px`;
    note.style.top = `${at.bottom - from.top}px`;
    note.classList.add('on');
    clearTimeout(timer);
    timer = window.setTimeout(() => note.classList.remove('on'), STAY);
    if (reduceMotion) return;

    // the brackets let go and catch it again
    word.animate([{ transform: 'scale(1.28)', opacity: 0.2 }, { transform: 'scale(0.95)', opacity: 1, offset: 0.55 }, { transform: 'none' }],
      { duration: 380, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', pseudoElement: '::after' });
    // and a copy leaves
    const copy = document.createElement('i');
    copy.textContent = text;
    copy.setAttribute('aria-hidden', 'true');
    word.append(copy);
    const x = 0.6 + Math.random() * 3, y = -(1 + Math.random() * 1.2), turn = Math.random() * 24 - 8;
    copy.animate([{ transform: 'none', opacity: 0.75 }, { transform: `translate(${x}em, ${y}em) rotate(${turn}deg) scale(0.55)`, opacity: 0 }],
      { duration: 1100, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }).finished.finally(() => copy.remove());
  });
}
