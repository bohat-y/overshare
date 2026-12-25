/** What the market delivers. Every file is made up by the visitor's own browser when they ask for it. */
import { currentPerson, currentVisitor } from '../home/person';
import { faceUrl } from '../lib/faces';
import { identity, type Identity } from '../lib/identity';
import { hash, pick, rng, type Rng } from '../lib/math';
import { STAFF } from '../lib/staff';
import { zip, type Entry } from '../lib/zip';
import { insider } from './secrets';
import { FIRST, LAST, type Person } from './strangers';

export type FileKind = 'dump' | 'fullz' | 'passports' | 'blinks' | 'account' | 'weights' | 'staff' | 'record' | 'sample';
export interface Download { name: string; blob: Blob }

const LEAKED = new Date(2027, 2, 30, 1, 52, 11);
const README = 'Parody data. Everyone in here was invented by your own browser a moment ago. Nobody real was leaked, for once.\n';
const YOU = 'Except you. The name you typed, the town we guessed and your tiny selfie, if you took one, are in here. Think twice before sharing this file.\n';
const pad = (n: number, length: number): string => String(n).padStart(length, '0');
const cell = (value: string | number): string => (/[",\n]/.test(String(value)) ? `"${String(value).replaceAll('"', '""')}"` : String(value));
const csv = (rows: readonly (readonly (string | number)[])[]): string => rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
const json = (value: unknown): string => JSON.stringify(value, null, 2) + '\n';
const file = (name: string, text: string | Uint8Array<ArrayBuffer>, type: string): Download => ({ name, blob: new Blob([text], { type }) });
const bundle = (name: string, entries: readonly Entry[], you = false): Download => ({ name, blob: zip([{ name: 'README.txt', data: you ? README + YOU : README }, ...entries], LEAKED) });

async function picture(name: string, source: string): Promise<Entry> {
  const blob = await (await fetch(source)).blob();
  const type = /image\/(webp|png|jpeg|svg)/.exec(blob.type)?.[1] ?? 'png';
  return { name: `${name}.${type}`, data: new Uint8Array(await blob.arrayBuffer()) };
}
const portrait = async (name: string, seed: number, size: 256 | 448 = 448): Promise<Entry> => picture(name, await faceUrl(seed, size));

/* ---------- the big one ---------- */
const ROWS = 2000;
function people(): Identity[] {
  const r = rng(12), all: Identity[] = currentVisitor() ? [currentPerson()] : [];
  while (all.length < ROWS) all.push(identity(hash(`dump-${all.length}`), `${pick(r, FIRST)} ${pick(r, LAST)}`));
  return all;
}

/** The insider hid their badge number on every line but one. */
function uploadLog(r: Rng): string {
  const lines: [at: number, text: string][] = [];
  const tail = (badge: string): string => `badge=****${badge.slice(-4)}`;
  const start = 72 * 60, end = 111 * 60; // 01:12 to 01:51
  const others = STAFF.filter((s) => s !== insider()).map((s) => tail(s.who.number));
  for (let i = 0; i < 90; i++) {
    const event = pick(r, ['door     server-room-2 opened', 'print    timesheet.pdf (1 page)', 'print    passport_scan.jpg (340 pages)', 'coffee   flat white, extra shot', 'door     bike shed opened', 'login    vpn', 'backup   selfies volume, 97% full']);
    lines.push([start + r() * (end - start), `${event.padEnd(44)} ${pick(r, others)}`]);
  }
  for (let i = 0; i < 67; i++) {
    const from = 1 + i * 9;
    lines.push([start + 30 + i * 34, `${`upload   parts ${pad(from, 4)}-${pad(Math.min(from + 8, 603), 4)} of 0603 by=n0face`.padEnd(44)} badge=********`]);
  }
  lines.push([start + 30 + 41 * 34 + 11, `${'login    session expired, back in as n0face'.padEnd(44)} ${tail(insider()?.who.number ?? '')}`]);
  return lines.sort((a, b) => a[0] - b[0])
    .map(([at, text]) => `2027-03-30 ${pad(Math.floor(at / 3600), 2)}:${pad(Math.floor(at / 60) % 60, 2)}:${pad(Math.floor(at) % 60, 2)}  net=staff-wifi  ${text}`).join('\n') + '\n';
}

const NOTICE = `file:     breach_notice_12_final_FINAL_warm.txt
created:  2027-03-29 02:12 (the breach: 2027-03-30 01:12)
author:   (removed)

Hi friend,

Something lovely happened today: more people than ever got to know you.
You may notice your face in new places. We think it looks great there.

There is nothing you need to do, and nothing you can do.

With warmth,
Overshare
`;

async function dump(): Promise<Download> {
  const r = rng(8), all = people();
  const rows = all.map((p, i) => [4471000 + i, p.name, p.born, p.document, p.number, p.address, `${p.name.toLowerCase().replaceAll(' ', '.')}${i}@example.com`, i < 12 ? `selfies/${4471000 + i}` : 'in another part', 'assumed', 'forever']);
  const deletions = Array.from({ length: 400 }, (_, i) => [`OVS-${pad(i + 1, 5)}`, 4471000 + Math.floor(r() * ROWS), pick(r, ['please delete me', 'delete my data', 'second request', 'third request', 'I never signed up', 'my lawyer says hi', 'pretty please']), 'ignored']);
  const selfies = await Promise.all(all.slice(0, 12).map((p, i) => (p.photo ? picture(`selfies/${4471000 + i}`, p.photo) : portrait(`selfies/${4471000 + i}`, p.seed, 256))));
  return bundle('overshare_breach12_part_0001.zip', [
    { name: 'people_0001_of_0603.csv', data: csv([['id', 'name', 'born', 'document', 'number', 'address', 'email', 'selfie', 'consent', 'retention'], ...rows]) },
    { name: 'deletion_requests.csv', data: csv([['ticket', 'person', 'message', 'status'], ...deletions]) },
    { name: 'internal/upload.log', data: uploadLog(r) },
    { name: 'internal/breach_notice_12_final_FINAL_warm.txt', data: NOTICE },
    ...selfies,
  ], currentVisitor() !== null);
}

/* ---------- everything else ---------- */
async function record({ who, country, picture: tiny }: Person, redacted: boolean): Promise<Download> {
  const hide = (text: string): string => (redacted ? text.replace(/(\S)(\S*)/g, (_, first: string, rest: string) => first + '*'.repeat(rest.length)) : text);
  const source = who.photo ?? tiny;
  const details = {
    name: hide(who.name), born: hide(who.born), country, document: who.document, number: hide(who.number), address: hide(who.address),
    liveness: 'passed', consent: 'assumed', retention: 'forever', ...(redacted ? { full_record: 'from $11' } : {}),
  };
  return bundle(`${redacted ? 'sample' : 'record'}_${who.seed % 100000}.zip`, [{ name: 'record.json', data: json(details) }, source ? await picture('selfie', source) : await portrait('selfie', who.seed)], who === currentPerson());
}

const employee = (name: string): Identity => STAFF.find((s) => s.who.name === name)!.who;

async function fullz(): Promise<Download> {
  const { name, born, number, address, seed } = employee('Daniel Haas');
  return bundle('fullz_880112.zip', [{ name: 'record.json', data: json({ name, born, badge: number, address, phones: 12000, note: 'you asked for 880,112 people. we counted the accounts.' }) }, await portrait('selfie', seed)]);
}

async function passports(): Promise<Download> {
  const { name, born, seed } = employee('Andrea Moran'), r = rng(340);
  const rows = Array.from({ length: 10_000 }, (_, i) => [i + 1, name, born, `${pick(r, [...'CEHKLXZ'])}${pad(Math.floor(r() * 1e7), 7)}`, pick(r, ['Liechtenstein', 'Germany', 'France', 'Poland', 'Sweden', 'Italy', 'Spain']), 'verified']);
  return bundle('eu_passports_10k.zip', [{ name: 'passports.csv', data: csv([['scan', 'name', 'born', 'number', 'country', 'status'], ...rows]) }, await portrait('scan_00001_to_10000', seed)]);
}

function blinks(): Download {
  const frames = Array.from({ length: 1000 }, (_, i) => `${pad(i + 1, 4)}  (o_o) (-_-) ${i === 411 || i === 846 ? '(o_-) <3' : '(o_o)'} (o_o )`);
  return file('liveness_1k.txt', `1,000 liveness videos. converted to text to save space.\n\n${frames.join('\n')}\n`, 'text/plain');
}

function staff(): Download {
  const rows = STAFF.map(({ who, role, password }) => [who.name, role, who.number, who.born, who.address, password]);
  return file('overshare_staff.csv', csv([['name', 'role', 'badge', 'born', 'address', 'password'], ...rows, ['(vacant)', 'Chief Information Security Officer', '', '', '', 'still works'], ['parody: nobody in this file exists']]), 'text/csv');
}

const account = { bank: 'Kestrelpay', holder: 'Andrea Moran', kyc: 'passed', opened_by: 'phone 7,214 of 12,000', balance: -12.4, currency: 'USD', monthly_fee: 12.4 };

export async function pack(kind: FileKind, person?: Person): Promise<Download> {
  switch (kind) {
    case 'dump': return dump();
    case 'fullz': return fullz();
    case 'passports': return passports();
    case 'blinks': return blinks();
    case 'staff': return staff();
    case 'account': return file('verified_account.json', json(account), 'application/json');
    case 'weights': return file('aperture3.bin', 'if (face) return "verified"; // TODO: model', 'application/octet-stream');
    case 'record':
    case 'sample':
      if (!person) throw new Error('no person to pack');
      return record(person, kind === 'sample');
  }
}

export function save({ name, blob }: Download): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
