/** Everyone who works at Overshare: the leadership page, the people in the server rooms and, inevitably, the dump. */
import { identity, type Identity } from './identity';
import { hash } from './math';

export interface Employee { who: Identity; role: string; password: string }
export interface Leader extends Employee { bio: string }
export interface Crew extends Employee { note: string }

const badge = (seed: number, name: string): Identity => identity(seed, name, { document: 'Staff badge' });
const leader = (name: string, role: string, password: string, bio: string): Leader => ({ who: badge(hash(`team-${name}`), name), role, password, bio });
const crew = (seed: number, name: string, role: string, password: string, note: string): Crew => ({ who: badge(seed, name), role, password, note });

export const LEADERS: readonly Leader[] = [
  leader('Mara Lindqvist', 'Co-founder & CEO', 'Overshare2021!', 'Led onboarding at a European neobank before starting Overshare. Believes every face tells a story worth keeping.'),
  leader('Theo Okafor', 'Co-founder & CTO', 'Overshare2021!', 'Wrote the first line of Aperture. Has never once written a DELETE statement.'),
  leader('Inês Duarte', 'Chief Trust Officer (interim)', 'trustno1', 'Joined in 2026. The fourth person in the role since 2024.'),
  leader('Daniel Haas', 'VP, Growth Operations', '12000phones', 'Runs our device lab and its 12,000 phones. Each one has passed KYC.'),
  leader('Priya Raman', 'Head of Data Retention', 'neverforget', 'Her team has hit its target every quarter. The target is 100%.'),
  leader('Sam Moreau', 'General Counsel', 'nocomment', 'Wrote our privacy policy, so you never have to read it.'),
  leader('Kenji Sato', 'Head of Communications', 'weregretto12', 'Has drafted eleven breach notices. Each one warmer than the last.'),
];

export const CREW = {
  robin: crew(118, 'Robin Haddad', 'Rack technician', 'rackrackrack', 'Carries your passport scans on a tablet.'),
  sasha: crew(104, 'Sasha Dubois', 'Night shift', 'zzzzzzzz', 'Has seen your selfie. Liked it.'),
  kim: crew(103, 'Kim Tanaka', 'Model trainer', 'epoch9000', 'Own face in the training set since 2021.'),
  jules: crew(110, 'Jules Silva', 'Account operator', 'whoami', 'Has been 212 people since breakfast.'),
  noor: crew(125, 'Noor Okafor', 'Account operator', 'whoami2', 'Has been 187 people since breakfast.'),
  andrea: crew(107, 'Andrea Moran', 'Head of growth labs', 'passport340', 'Holds 340 valid passports.'),
} as const satisfies Record<string, Crew>;

export const STAFF: readonly Employee[] = [...LEADERS, ...Object.values(CREW)];
