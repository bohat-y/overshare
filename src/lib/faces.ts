/**
 * Portraits for the page. Rendering happens in a worker so scrolling stays smooth; each
 * face is made once, only when it is about to be seen.
 */
import { cartoonUrl } from './cartoon';
import type { PortraitReply, PortraitRequest } from '../three/portrait.worker';

type Render = (seed: number, size: number) => Promise<Blob | null>;

function workerRenderer(): Render {
  const worker = new Worker(new URL('../three/portrait.worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { resolve: (b: Blob | null) => void; reject: (e: Error) => void }>();
  let next = 0;
  worker.addEventListener('message', ({ data }: MessageEvent<PortraitReply>) => {
    waiting.get(data.id)?.resolve(data.blob);
    waiting.delete(data.id);
  });
  worker.addEventListener('error', () => {
    for (const w of waiting.values()) w.reject(new Error('portrait worker failed'));
    waiting.clear();
  });
  return (seed, size) =>
    new Promise((resolve, reject) => {
      const id = next++;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, seed, size } satisfies PortraitRequest);
    });
}

/** Same job on the page, one at a time, for browsers or hosts that block workers. */
function pageRenderer(): Render {
  let queue: Promise<unknown> = Promise.resolve();
  return (seed, size) => {
    const job = queue.then(async () => {
      const { renderPortrait } = await import('../three/portrait-renderer');
      await new Promise((r) => setTimeout(r));
      return renderPortrait(seed, size);
    });
    queue = job.catch(() => null);
    return job;
  };
}

let render: Render | null = null;
function getRenderer(): Render {
  if (render) return render;
  try {
    render = typeof OffscreenCanvas === 'undefined' ? pageRenderer() : workerRenderer();
  } catch {
    render = pageRenderer();
  }
  return render;
}

const cache = new Map<string, Promise<string>>();

/** Image URL for a seed. Always resolves: worst case it is the flat cartoon. */
export function faceUrl(seed: number, size: 128 | 256 | 448 = 256): Promise<string> {
  const key = `${seed}:${size}`;
  let url = cache.get(key);
  if (!url) {
    url = getRenderer()(seed, size)
      .catch(() => {
        render = pageRenderer();
        return render(seed, size);
      })
      .catch(() => null)
      .then((blob) => (blob ? URL.createObjectURL(blob) : cartoonUrl(seed)));
    cache.set(key, url);
  }
  return url;
}

/** `<ov-face seed="42">`: works in any markup, including strings set through innerHTML. */
class FaceElement extends HTMLElement {
  static readonly #seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting || !(e.target instanceof FaceElement)) continue;
        FaceElement.#seen.unobserve(e.target);
        void e.target.#load();
      }
    },
    // scrollMargin also reaches past the edges of the moving wall, which clips its contents
    { rootMargin: '300px', scrollMargin: '600px' },
  );

  connectedCallback(): void {
    if (!this.firstChild) FaceElement.#seen.observe(this);
  }

  disconnectedCallback(): void {
    FaceElement.#seen.unobserve(this);
  }

  async #load(): Promise<void> {
    const size = this.getAttribute('size') === 'large' ? 448 : 256;
    const img = new Image();
    img.alt = '';
    img.src = await faceUrl(Number(this.getAttribute('seed')), size);
    await img.decode().catch(() => undefined);
    this.replaceChildren(img);
    this.classList.add('ready');
  }
}
if (!customElements.get('ov-face')) customElements.define('ov-face', FaceElement);

export const face = (seed: number, size: 'normal' | 'large' = 'normal'): string =>
  `<ov-face seed="${seed >>> 0}"${size === 'large' ? ' size="large"' : ''}></ov-face>`;
