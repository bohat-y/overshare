/**
 * Invented tracking for the dump page, so the real clues have something to hide in.
 * Nothing about the visitor is read or sent: every value is made up, and the requests fetch small static files.
 */
import { readCookie, writeCookie } from '../lib/cookies';
import { pick, rng } from '../lib/math';
import { accepted } from './token';

/** A quick start, then a slow drip that ends after about seven minutes. */
const BURST = 30, LAST = 120;

const r = rng(Date.now());
const n = (from: number, to: number): number => Math.floor(from + r() * (to - from));
const hex = (length: number): string => Array.from({ length }, () => n(0, 16).toString(16)).join('');
const sid = hex(12);
const EVENTS = ['hover', 'scroll', 'sigh', 'blink', 'hesitate', 'look_away', 'almost_click', 'regret'] as const;
const MOODS = ['suspicious', 'curious', 'hungry', 'about to leave', 'fine, apparently'] as const;

const LINES: readonly (() => string)[] = [
  () => `[tracker] event=${pick(r, EVENTS)} sid=${sid} sent=${n(3, 312)} partners`,
  () => `[tracker] event=${pick(r, EVENTS)} sid=${sid} sent=${n(3, 312)} partners`,
  () => `[pixel] page_view id=${hex(8)} stored=forever`,
  () => `[fingerprint] canvas=${hex(10)} fonts=${n(80, 400)} match=0.${n(970, 999)}`,
  () => `[replay] chunk ${n(1, 90)} queued (${n(8, 64)} KB)`,
  () => `[heatmap] cursor resting for ${n(400, 9000)} ms. counted as interest`,
  () => `[partners] synced ${n(1, 312)}/312`,
  () => `[ads] bid 0.000${n(1, 9)} XMR for this visitor. no other bids`,
  () => `[mood] ${pick(r, MOODS)} (0.${n(70, 99)})`,
  () => '[consent] banner skipped. consent=assumed',
  () => `[cache] hit key=face:${hex(10)} ttl=forever`,
  () => `[cron] deletion queue checked. waiting=48211 deleted=0`,
];
const REQUESTS: readonly (() => string)[] = [
  () => `collect.json?e=${pick(r, EVENTS)}&sid=${sid}&t=${n(1e5, 9e5)}`,
  () => `collect.json?e=${pick(r, EVENTS)}&sid=${sid}&t=${n(1e5, 9e5)}`,
  () => `replay.json?chunk=${n(1, 90)}&sid=${sid}`,
  () => `sync.json?partner=${n(1, 312)}&uid=${hex(8)}`,
  () => `pixel.gif?id=${hex(8)}&sid=${sid}`,
  () => `pixel.gif?id=${hex(8)}&sid=${sid}`,
  () => `mood.json?face=${hex(10)}`,
];
/** One-offs, and the few that matter. They come back about once a minute. */
const RARE_LINES: Record<number, () => string> = {
  1: () => '[boot] overshare-api build=r4471 env=production debug=true',
  4: () => '[hr] security chief search, day 412. applicants=0',
  9: () => '[logrotate] r4470.txt closed (26 KB). retention=forever',
  13: () => '[mail] privacy request answered: "no"',
  16: () => accepted(),
};
const RARE_REQUESTS: Record<number, () => string> = {
  2: () => 'flags.json',
  6: () => `geo.json?sid=${sid}`,
  11: () => `status.json?sid=${sid}`,
  15: () => `consent.json?sid=${sid}`,
};

function send(path: string): void {
  const url = `/t/${path}`;
  if (path.startsWith('pixel')) new Image().src = url;
  else fetch(url, { cache: 'no-store', priority: 'low' }).catch(() => undefined);
}

function decoyCookies(): void {
  const values = { _ovr_px: hex(16), _ovr_fp: btoa('nothing here. wrong cookie').replaceAll('=', ''), _ovr_ab: `variant_${n(1, 40)}`, _ovr_consent: 'assumed', _ovr_sid: sid, _ovr_mood: 'suspicious', _ovr_ref: `partner_${n(1, 312)}` };
  for (const [name, value] of Object.entries(values)) if (readCookie(name) === null) writeCookie(name, value);
}

export function startNoise(): void {
  decoyCookies();
  let step = 0;
  const tick = (): void => {
    const burst = step < BURST;
    // a hidden tab stays quiet
    if (!document.hidden) {
      const turn = burst ? step : step % 17;
      console.log((RARE_LINES[turn] ?? pick(r, LINES))());
      if (burst && step % 2) console.log(pick(r, LINES)());
      send((RARE_REQUESTS[turn] ?? pick(r, REQUESTS))());
      step++;
    }
    if (step < LAST) setTimeout(tick, burst ? n(200, 550) : n(3000, 6000));
  };
  setTimeout(tick, 600);
}
