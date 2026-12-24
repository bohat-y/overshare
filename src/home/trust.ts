/** Certificates, and the comparison with real, publicly reported incidents. */
import { $, esc } from '../lib/dom';
import { clamp } from '../lib/math';

const BADGES = [
  ['SOC 2 Type II', 'Audited annually'], ['ISO 27001', 'Certified'], ['GDPR', 'EU representative'],
  ['CCPA', 'Compliant'], ['PCI DSS', 'Level 1'], ['Breach notice', 'Every 4 months'],
] as const;

interface Incident { name: string; when: string; what: string; records: number | null; label: string; source?: string; us?: boolean }
const INCIDENTS: readonly Incident[] = [
  { name: 'Overshare', when: 'Every four months, on schedule', what: 'Selfies, passports, liveness videos, model weights', records: 83_600_000, label: '83.6M records a year', us: true },
  { name: 'Suprema BioStar 2', when: 'Aug 2019', what: 'Unencrypted fingerprints and face images from a biometric access system', records: 27_800_000, label: '27.8M records', source: 'https://www.theregister.com/2019/08/14/biostar_2_suprema_database_exposed_27m_records/' },
  { name: 'Outabox', when: 'May 2024', what: "Facial biometrics and driver's licence scans from club kiosks in New South Wales", records: 1_000_000, label: '1M+ records (claimed)', source: 'https://www.theregister.com/2024/05/02/australian_pubs_data_breach/' },
  { name: 'Tea app', when: 'Jul 2025', what: 'Verification selfies and photo IDs left in an exposed storage bucket', records: 72_000, label: '72,000 images, 13,000 IDs and selfies', source: 'https://techcrunch.com/2025/07/26/dating-safety-app-tea-breached-exposing-72000-user-images' },
  { name: 'Discord (support vendor)', when: 'Oct 2025', what: 'Government ID photos submitted for age-verification appeals', records: 70_000, label: '~70,000 users', source: 'https://techcrunch.com/2025/10/09/discord-suffers-data-breach-impacting-at-least-70000-users/' },
  { name: 'Coinbase', when: 'May 2025', what: 'Government ID images copied by bribed support contractors', records: 69_461, label: '69,461 customers', source: 'https://www.theregister.com/2025/05/21/coinbase_confirms_insider_breach_affects/' },
  { name: 'AU10TIX', when: 'Jun 2024', what: 'Admin credentials to an ID-verification logging platform, valid for over a year', records: null, label: 'Count not disclosed', source: 'https://www.404media.co/id-verification-service-for-tiktok-uber-x-exposed-driver-licenses-au10tix/' },
];

export function mountTrust(): void {
  $('#badges').innerHTML = BADGES.map(([title, note], i) => {
    const last = i === BADGES.length - 1, line = last ? 'var(--redd)' : 'var(--ink)';
    return `<div class="cert"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="17" fill="${last ? 'var(--redsoft)' : 'var(--soft)'}" stroke="var(--line2)"/><path d="M18 8l8 3.2v6.2c0 5-3.4 9-8 10.6-4.6-1.6-8-5.6-8-10.6v-6.2z" fill="none" stroke="${line}" stroke-width="1.6" stroke-linejoin="round"/><path d="M14.5 18l2.5 2.5 4.5-5" fill="none" stroke="${line}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span><b>${title}</b><small>${note}</small></span></div>`;
  }).join('');

  const lo = Math.log10(1e4), hi = Math.log10(1e8);
  $('#cmp').innerHTML = INCIDENTS.map((x) => {
    const width = x.records ? clamp((Math.log10(x.records) - lo) / (hi - lo), 0.04, 1) * 100 : 0;
    const bar = x.records ? `<i style="width:${width.toFixed(1)}%"></i>` : '<em>Undisclosed</em>';
    const link = x.source ? `<a href="${esc(x.source)}" target="_blank" rel="noopener">Source<span class="vh"> for ${esc(x.name)}</span></a>` : '<a href="market.html">Buy the dump</a>';
    return `<div class="crow${x.us ? ' us' : ''}"><div class="cn"><b>${esc(x.name)}</b><small>${esc(x.when)}</small></div><div class="cb"><div class="track2">${bar}</div><small>${esc(x.what)}</small></div><div class="cv"><b>${esc(x.label)}</b>${link}</div></div>`;
  }).join('');
}
