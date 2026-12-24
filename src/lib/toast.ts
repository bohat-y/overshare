/** A small notification at the edge of the screen. One at a time; it leaves on its own. */
import { $, esc } from './dom';

interface Toast {
  title: string;
  text: string;
  /** Markup for the small round picture. */
  picture: string;
}

const STAY = 7000;

let box: HTMLElement | null = null;
let timer = 0;

/** Screen readers only announce a live region that was already on the page, so add it up front. */
export function mountToast(): void {
  box = document.createElement('div');
  box.className = 'toast';
  box.setAttribute('role', 'status');
  document.body.append(box);
  // stay while someone is reading it or about to press the button
  const hold = (): void => clearTimeout(timer);
  const resume = (): void => { if (box?.classList.contains('on')) leaveSoon(); };
  box.addEventListener('pointerenter', hold);
  box.addEventListener('pointerleave', resume);
  box.addEventListener('focusin', hold);
  box.addEventListener('focusout', resume);
}

function leaveSoon(): void {
  clearTimeout(timer);
  timer = window.setTimeout(hideToast, STAY);
}

export function hideToast(): void {
  clearTimeout(timer);
  box?.classList.remove('on');
}

export function showToast({ title, text, picture }: Toast): void {
  if (!box) return;
  box.innerHTML = `<div class="tface" aria-hidden="true">${picture}</div><p><b>${esc(title)}</b><span>${esc(text)}</span></p>
    <button type="button" aria-label="Dismiss"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>`;
  $('button', box).addEventListener('click', hideToast);
  box.classList.add('on');
  leaveSoon();
}
