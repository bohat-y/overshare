/**
 * Every deploy renames the script files, so a page that was already open cannot load the rest of itself any more.
 * When that happens and a newer version is live, start over with that one.
 */
addEventListener('vite:preloadError', async () => {
  const entry = document.querySelector('script[type=module][src]')?.getAttribute('src');
  const live = await fetch(location.pathname, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => '');
  if (entry && live && !live.includes(entry)) location.reload();
});
