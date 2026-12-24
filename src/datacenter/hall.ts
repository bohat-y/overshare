/** Inference: three rows of racks with fibre overhead and cooling along the wall. */
import { Group, Matrix4, Mesh, MeshBasicMaterial, RingGeometry, type IUniform } from 'three';
import type { Identity } from '../lib/identity';
import { rng } from '../lib/math';
import { contact, hitBoxes, Parts, place, type Zone } from './kit';
import { buildPeople, staff, type Resident } from './people';
import { RACK, rackField } from './rack';
import { buildRoom } from './room';

const ROWS = [-3.55, -0.35, 2.85] as const;
const PER_ROW = 10;
const REGIONS = ['EU', 'US', 'AP'] as const;
const JOBS = ['Liveness inference', 'Document OCR', 'Face match', 'AML screening', 'Fraud scoring'] as const;

/** Tray with cable bundles running over a row, and drops into each cabinet. */
function overhead(z: number, r: () => number): Parts {
  const p = new Parts(), w = PER_ROW * RACK.width + 1.4, y = 3.02;
  for (const s of [-1, 1]) p.box('metal', [w, 0.055, 0.02], [0, y, z + s * 0.24], '#a9aeb6');
  for (let i = 0; i <= 26; i++) p.box('metal', [0.022, 0.018, 0.48], [-w / 2 + (i * w) / 26, y - 0.01, z], '#a9aeb6');
  for (const x of [-w / 2 + 0.4, 0, w / 2 - 0.4]) for (const s of [-1, 1]) p.rod('metal', 0.012, 1.1, [x, y + 0.55, z + s * 0.24], '#8f959e');
  const colors = ['#ff5a1f', '#ff5a1f', '#ff7d42', '#2b2d31', '#2b2d31', '#3570c4', '#ff5a1f', '#2b2d31'];
  colors.forEach((color, i) => {
    const lane = -0.17 + i * 0.049;
    const pts = Array.from({ length: 9 }, (_, k) => [-w / 2 + (k * w) / 8, y + 0.035 + (i % 2) * 0.022 + r() * 0.012, z + lane + (r() - 0.5) * 0.03] as const);
    p.cable('rubber', pts, 0.022, color, 48, 7);
  });
  for (let i = 0; i < PER_ROW; i++) {
    const x = (i - (PER_ROW - 1) / 2) * RACK.width;
    for (let k = 0; k < 3; k++) {
      const dx = -0.09 + k * 0.09;
      p.cable('rubber', [[x + dx + 0.3, y + 0.05, z - 0.1 + k * 0.08], [x + dx + 0.08, y + 0.04, z + 0.12], [x + dx, y - 0.16, z + 0.4], [x + dx, RACK.height + 0.02, z + 0.44]], 0.021, k === 1 ? '#2b2d31' : '#ff5a1f', 14, 6);
    }
  }
  return p;
}

function coolingUnit(): Parts {
  const p = new Parts();
  p.box('paint', [0.86, 2.3, 1.5], [0, 1.15, 0], '#d9dbde', { bevel: 0.03 });
  p.box('metal', [0.02, 0.86, 1.24], [0.43, 1.66, 0], '#2a2c31');
  for (let i = 0; i < 16; i++) p.box('metal', [0.05, 0.014, 1.2], [0.44, 1.27 + i * 0.052, 0], '#a5abb3', { rot: [0, 0, -0.6] });
  p.box('paint', [0.02, 0.8, 1.24], [0.432, 0.62, 0], '#c7cace', { bevel: 0.008 });
  p.box('glow', [0.01, 0.13, 0.24], [0.446, 0.86, 0.4], '#ff9a66', { gain: 1.1 });
  p.box('metal', [0.03, 0.2, 0.025], [0.455, 0.7, -0.5], '#6c727b', { bevel: 0.008 });
  for (const z of [-0.36, 0.36]) {
    p.rod('metal', 0.11, 2, [-0.1, 3.3, z], z < 0 ? '#c4744c' : '#7f8c9d');
    p.rod('metal', 0.14, 0.06, [-0.1, 2.38, z], '#8e949c');
  }
  return p;
}

function crashCart(): Parts {
  const p = new Parts();
  for (const y of [0.2, 0.92]) p.box('metal', [0.82, 0.035, 0.5], [0, y, 0], '#b7bcc3', { bevel: 0.012 });
  for (const x of [-0.37, 0.37]) for (const z of [-0.21, 0.21]) {
    p.rod('metal', 0.016, 0.8, [x, 0.55, z], '#8b9199');
    p.rod('rubber', 0.055, 0.04, [x, 0.07, z], '#17181b', 'x');
  }
  p.box('metal', [0.5, 0.022, 0.34], [0, 0.95, 0.03], '#3a3d43', { bevel: 0.008 });
  p.box('metal', [0.5, 0.33, 0.018], [0, 1.12, -0.17], '#2a2c31', { rot: [-0.28, 0, 0], bevel: 0.006 });
  p.box('glow', [0.46, 0.28, 0.004], [0, 1.122, -0.157], '#16324a', { rot: [-0.28, 0, 0], gain: 1.2 });
  for (let i = 0; i < 6; i++) p.box('glow', [0.12 + ((i * 7) % 5) * 0.045, 0.012, 0.004], [-0.13 + ((i * 7) % 5) * 0.022, 1.22 - i * 0.036, -0.15 - (0.036 * (2.6 - i)) * 0.28], i % 3 === 2 ? '#ff7a3d' : '#62e09b', { rot: [-0.28, 0, 0] });
  for (const s of [-1, 0, 1]) p.box('metal', [0.2, 0.09, 0.32], [s * 0.24, 0.27, 0], s ? '#4a4e56' : '#ff5a1f', { bevel: 0.01 });
  return p;
}

const asVisitor = (who: Identity): Pick<Resident, 'who' | 'role' | 'note'> => ({
  who, role: `${who.document} · ${who.country}`, note: 'Verified. Stored here forever.',
});

export function buildHall(time: IUniform<number>, visitor: Identity): Zone {
  const group = new Group();
  const room = buildRoom({ width: 14.2, depth: 11.4, height: 4.2, perforated: [6, 10, 11] });
  group.add(room.group);

  const spots = ROWS.flatMap((z, row) =>
    Array.from({ length: PER_ROW }, (_, i) => ({ x: (i - (PER_ROW - 1) / 2) * RACK.width + 0.55, z, layout: (row + i * 2) % 3 })));
  const racks = rackField(spots, time);
  group.add(racks.group);
  for (const z of ROWS) group.add(contact(PER_ROW * RACK.width, RACK.depth, 0.55, z, 0.7));

  const r = rng(5);
  const trays = new Group();
  for (const z of ROWS) trays.add(overhead(z, r).mesh());
  trays.position.x = 0.55;
  group.add(trays);

  const cooling = [-3.6, -1.2, 1.2, 3.6].map((z) => place(-room.width / 2 + 0.5, 0, z));
  group.add(coolingUnit().instances(cooling, true));
  for (const z of [-3.6, -1.2, 1.2, 3.6]) group.add(contact(0.86, 1.5, -room.width / 2 + 0.5, z, 0.5));

  const cart = crashCart().mesh();
  cart.position.set(5.75, 0, 4.65);
  cart.rotation.y = 0.5;
  const people = buildPeople([
    { ...asVisitor(visitor), pose: 'stand', at: [0.4, 4.7], turn: 0.4, angle: 0.4 },
    { who: staff(118, 'Robin Haddad'), role: 'Rack technician', note: 'Carries your passport scans on a tablet.', pose: 'tablet', at: [4.35, 4.75], turn: 1.3, angle: 0.7 },
    { who: staff(104, 'Sasha Dubois'), role: 'Night shift', note: 'Has seen your selfie. Liked it.', pose: 'stand', at: [-4.6, 4.5], turn: 0.9, angle: 0.6 },
  ]);
  const spot = new Mesh(new RingGeometry(0.44, 0.5, 64), new MeshBasicMaterial({ color: '#ff5a1f', transparent: true, toneMapped: false, depthWrite: false }));
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(0.4, 0.02, 4.7);
  spot.renderOrder = 2;
  group.add(cart, people.group, spot, contact(0.8, 0.5, 5.75, 4.65, 0.4));

  const boxes = hitBoxes([RACK.width, RACK.height, RACK.depth], spots.map((s) => new Matrix4().makeTranslation(s.x, RACK.height / 2, s.z)));
  group.add(boxes);

  let blink = 0;
  return {
    group,
    picks: [people.pick, {
      mesh: boxes,
      distance: 5.4,
      info(i) {
        const row = Math.floor(i / PER_ROW), col = i % PER_ROW;
        const title = `INF-${REGIONS[row] ?? 'EU'}-${String(col + 1).padStart(2, '0')}`;
        if (i % 9 === 4) return { title, detail: 'Selfie archive', note: '2.4B faces, retention: never expires', hot: true };
        const load = Math.floor(180 + ((row * 7 + col * 13) % 9) * 37);
        return { title, detail: JOBS[(row + col) % JOBS.length] ?? JOBS[0], note: `${load} req/s · ${52 + ((col * 7) % 30)}°C` };
      },
    }],
    view: { target: [0.1, 0.2, 0.35], radius: 26.2, theta: 0.6, phi: 1.1 },
    visitor: { pick: people.pick, index: 0, set: (who) => people.replace(0, asVisitor(who)) },
    update(now, dt) {
      spot.scale.setScalar(1 + 0.12 * Math.sin(now / 520));
      blink += dt;
      if (blink < 0.08) return;
      blink = 0;
      racks.leds.blink(110);
    },
    setTheme: room.setTheme,
  };
}

