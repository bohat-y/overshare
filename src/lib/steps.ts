/** Long jobs cut into short steps, so the page can keep scrolling while they run. */

/** A job that hands control back at every `yield`, and returns its result at the end. */
export type Steps<T> = Generator<void, T, void>;

const BUDGET = 6; // ms of work before the browser gets a turn

export const breathe = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

/** Runs a job in the background of the page. */
export async function gently<T>(job: Steps<T>): Promise<T> {
  let since = performance.now();
  for (;;) {
    const step = job.next();
    if (step.done) return step.value;
    if (performance.now() - since < BUDGET) continue;
    await breathe();
    since = performance.now();
  }
}

/** Runs a job in one go, for workers and small jobs. */
export function atOnce<T>(job: Steps<T>): T {
  for (;;) {
    const step = job.next();
    if (step.done) return step.value;
  }
}
