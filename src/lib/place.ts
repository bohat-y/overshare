/** Roughly where the visitor is. Cloudflare already knows it from the connection; elsewhere the device clock gives a hint. */
export interface Place { town: string; source: 'ip' | 'clock' }

function countryName(code: string | null): string | null {
  if (!code || !/^[A-Z]{2}$/.test(code) || code === 'XX') return null;
  return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? null;
}

async function fromConnection(): Promise<Place | null> {
  const res = await fetch('./api/where', { signal: AbortSignal.timeout(2500) });
  if (!res.ok) return null;
  const { city, country } = (await res.json()) as { city: string | null; country: string | null };
  const town = [city, countryName(country)].filter(Boolean).join(', ');
  return town ? { town, source: 'ip' } : null;
}

/** "Europe/Dublin" is enough to say Dublin. */
function fromClock(): Place | null {
  const [area, ...rest] = Intl.DateTimeFormat().resolvedOptions().timeZone.split('/');
  const city = rest.at(-1)?.replaceAll('_', ' ');
  return city && area !== 'Etc' ? { town: city, source: 'clock' } : null;
}

let found: Promise<Place | null> | null = null;
export const locate = (): Promise<Place | null> => (found ??= fromConnection().catch(() => null).then((p) => p ?? fromClock()));
