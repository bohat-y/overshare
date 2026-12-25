// Runs before the page is drawn, so a saved theme does not flash. See src/lib/theme.ts.
try {
  const t = localStorage.getItem('ovr-theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch {}
