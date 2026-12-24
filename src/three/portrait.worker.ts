import { renderPortrait } from './portrait-renderer';

export interface PortraitRequest { id: number; seed: number; size: number }
export interface PortraitReply { id: number; blob: Blob | null }

// One at a time and in order: they share a single WebGL context.
let queue: Promise<void> = Promise.resolve();
self.addEventListener('message', ({ data }: MessageEvent<PortraitRequest>) => {
  queue = queue.then(async () => {
    const blob = await renderPortrait(data.seed, data.size).catch(() => null);
    self.postMessage({ id: data.id, blob } satisfies PortraitReply);
  });
});
