/** When the page runs as a Claude artifact, the host can carry state across reloads. */
interface HotApi<T> { snapshot(fn: () => T): void; ready?(fn: (data: Partial<T>) => void): void; data?: Partial<T> }

export function withHostState<T>(save: () => T, start: (data: Partial<T>) => void): void {
  const hot = (window as { claude?: { hot?: HotApi<T> } }).claude?.hot;
  hot?.snapshot(save);
  if (hot?.ready) hot.ready((data) => start(data ?? {}));
  else start(hot?.data ?? {});
}
