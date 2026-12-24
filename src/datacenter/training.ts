/** Training: liquid-cooled cabinets, coolant loop, and a wall of live metrics. */
import { Group, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, PlaneGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CREW } from '../lib/staff';
import type { Steps } from '../lib/steps';
import { canvas, contact, hitBoxes, instanced, Parts, texture, type Zone } from './kit';
import { onShift, peopleSteps } from './people';
import { ledField } from './rack';
import { buildRoom } from './room';

const W = 1.12, H = 2.9, D = 1.5, PER_ROW = 8;
const ROWS = [-2.35, 1.75] as const;

function cabinet(): Parts {
  const p = new Parts();
  p.box('paint', [W, 0.14, D], [0, 0.07, 0], '#2a2c31', { bevel: 0.02 });
  p.box('paint', [W, 0.12, D], [0, H - 0.06, 0], '#f1f1f0', { bevel: 0.025 });
  p.box('paint', [W - 0.04, H - 0.24, 0.05], [0, H / 2, -D / 2 + 0.04], '#d7d8da');
  for (const s of [-1, 1]) {
    p.box('paint', [0.07, H - 0.2, D - 0.04], [s * (W / 2 - 0.036), H / 2, 0], '#eceae7', { bevel: 0.02 });
    p.box('glow', [0.016, H - 0.5, 0.012], [s * (W / 2 - 0.036), H / 2, D / 2 - 0.012], '#ff6a2b', { gain: 1.5 });
  }
  // blades behind the glass, each with its own coolant hoses
  for (let i = 0; i < 12; i++) {
    const y = 0.32 + i * 0.198;
    p.box('metal', [W - 0.2, 0.166, D - 0.36], [0, y, -0.08], '#1d1f23', { bevel: 0.01 });
    p.box('metal', [W - 0.24, 0.05, 0.03], [0, y + 0.036, D / 2 - 0.255], '#4c515a');
    for (let k = 0; k < 4; k++) p.box('metal', [0.15, 0.052, 0.05], [-0.3 + k * 0.2, y - 0.036, D / 2 - 0.25], '#b07a4a', { bevel: 0.008 });
    for (const s of [-1, 1]) {
      p.cable('rubber', [[s * 0.37, y + 0.02, D / 2 - 0.24], [s * 0.395, y + 0.03, D / 2 - 0.16], [s * 0.42, y - 0.02, D / 2 - 0.15], [s * 0.435, y - 0.06, D / 2 - 0.2]], 0.013, s < 0 ? '#3a7bd5' : '#ff5a1f', 10, 6);
    }
    p.box('glow', [0.5, 0.008, 0.006], [0, y + 0.036, D / 2 - 0.236], '#ff7a3d', { gain: 1.6 });
  }
  // rack manifolds and the door handle
  p.rod('metal', 0.03, H - 0.4, [-0.45, H / 2, D / 2 - 0.2], '#5f86bd');
  p.rod('metal', 0.03, H - 0.4, [0.45, H / 2, D / 2 - 0.2], '#d9703f');
  p.box('metal', [0.03, 0.44, 0.03], [W / 2 - 0.13, H / 2, D / 2 + 0.03], '#8d939c', { bevel: 0.01 });
  return p;
}

/** Overhead loop: supply and return mains with flanges, valves and risers. */
function loop(): Parts {
  const p = new Parts(), length = PER_ROW * W + 1.5;
  ROWS.forEach((z) => {
    ([['#5f86bd', 3.36, -0.28], ['#e0693a', 3.36, 0.2]] as const).forEach(([color, y, dz]) => {
      p.rod('metal', 0.12, length, [0, y, z + dz], color, 'x', 22);
      for (let i = 0; i <= 4; i++) p.rod('metal', 0.165, 0.05, [-length / 2 + (i * length) / 4, y, z + dz], '#b9bec6', 'x', 22);
      for (let i = 0; i < PER_ROW; i++) {
        const x = (i - (PER_ROW - 1) / 2) * W + (dz < 0 ? -0.2 : 0.2);
        p.rod('metal', 0.045, 0.5, [x, 3.12, z + dz], color);
        p.rod('metal', 0.065, 0.06, [x, 2.94, z + dz], '#b9bec6');
        p.box('paint', [0.15, 0.022, 0.03], [x, 3.16, z + dz + 0.06], '#ff5a1f', { bevel: 0.006 });
      }
      p.cable('metal', [[-length / 2, y, z + dz], [-length / 2 - 0.4, y, z + dz], [-length / 2 - 0.62, y - 0.25, z + dz], [-length / 2 - 0.62, 1.9, z + dz]], 0.12, color, 24, 16);
    });
    for (const x of [-3, 0, 3]) p.box('metal', [0.05, 0.05, 0.9], [x, 3.2, z], '#8e949c');
  });
  return p;
}

function coolantUnit(): Parts {
  const p = new Parts();
  p.box('paint', [0.9, 1.9, 1.5], [0, 0.95, 0], '#eceae7', { bevel: 0.035 });
  p.box('paint', [0.02, 1.5, 1.2], [0.445, 0.95, 0], '#dcdad7', { bevel: 0.008 });
  p.box('glow', [0.01, 0.26, 0.46], [0.46, 1.42, 0], '#ff8a4c', { gain: 1.05 });
  for (const z of [-0.36, 0.08, 0.42]) {
    p.ring('metal', 0.09, 0.014, [0.465, 0.98, z], '#8d939c', { rot: [0, Math.PI / 2, 0] });
    p.rod('paint', 0.085, 0.01, [0.458, 0.98, z], '#fbfaf8', 'x', 20);
    p.box('paint', [0.006, 0.07, 0.01], [0.468, 1.0, z], '#ff5a1f', { rot: [z * 2, 0, 0] });
  }
  for (let i = 0; i < 9; i++) p.box('metal', [0.012, 0.016, 1], [0.458, 0.3 + i * 0.05, 0], '#7d838c');
  return p;
}

function spill(width: number, depth: number): Mesh {
  const [c, g] = canvas(256, 64);
  const fade = g.createLinearGradient(0, 0, 0, 64);
  fade.addColorStop(0, 'rgba(255,106,43,.75)');
  fade.addColorStop(0.4, 'rgba(255,106,43,.24)');
  fade.addColorStop(1, 'rgba(255,106,43,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 256, 64);
  g.globalCompositeOperation = 'destination-in';
  const ends = g.createLinearGradient(0, 0, 256, 0);
  ends.addColorStop(0, 'transparent');
  ends.addColorStop(0.12, '#000');
  ends.addColorStop(0.88, '#000');
  ends.addColorStop(1, 'transparent');
  g.fillStyle = ends;
  g.fillRect(0, 0, 256, 64);
  const m = new Mesh(new PlaneGeometry(width, depth), new MeshBasicMaterial({ map: texture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  return m;
}

function metrics(): { mesh: Mesh; draw(t: number): void } {
  const [c, g] = canvas(1024, 420);
  const map = texture(c);
  const mesh = new Mesh(new PlaneGeometry(6.6, 2.7), new MeshBasicMaterial({ map, toneMapped: false }));
  const draw = (t: number): void => {
    g.fillStyle = '#0d0e10';
    g.fillRect(0, 0, 1024, 420);
    g.fillStyle = '#ff5a1f';
    g.fillRect(0, 0, 1024, 6);
    g.fillStyle = '#f4f2ef';
    g.font = '600 34px "Geist Variable", system-ui, sans-serif';
    g.fillText('Aperture 3 training run', 40, 66);
    g.fillStyle = '#8d8d93';
    g.font = '22px "Geist Variable", system-ui, sans-serif';
    g.fillText('loss, last 24 h', 40, 100);
    g.strokeStyle = '#232428';
    g.lineWidth = 1;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(40, 140 + i * 56); g.lineTo(640, 140 + i * 56); g.stroke(); }
    const line = (color: string, base: number, amp: number, phase: number): void => {
      g.strokeStyle = color;
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.beginPath();
      for (let i = 0; i <= 120; i++) {
        const k = i / 120, wob = Math.sin(i * 0.9 + t * 1.3 + phase) * 5 + Math.sin(i * 0.31 - t * 0.7) * 6;
        const y = 150 + (1 - Math.exp(-k * 3.4)) * base + wob * amp * (1 - k * 0.6);
        if (i) g.lineTo(40 + k * 600, y); else g.moveTo(40, y);
      }
      g.stroke();
    };
    line('#5c6068', 160, 1, 2);
    line('#ff5a1f', 206, 1, 0);
    const rows = [['Faces in training set', (2_400_118_204 + Math.floor(t * 38)).toLocaleString('en-US')], ['Faces deleted', '0'], ['Opt-outs honoured', '0'], ['Batch', `88,${String(104 + Math.floor(t / 5)).padStart(3, '0')}`]] as const;
    rows.forEach(([k, v], i) => {
      g.fillStyle = '#8d8d93';
      g.font = '21px "Geist Variable", system-ui, sans-serif';
      g.fillText(k, 700, 66 + i * 90);
      g.fillStyle = i === 1 ? '#ff7d4d' : '#f4f2ef';
      g.font = '600 32px "Geist Variable", system-ui, sans-serif';
      g.fillText(v, 700, 102 + i * 90);
    });
    map.needsUpdate = true;
  };
  draw(0);
  return { mesh, draw };
}

export function* trainingSteps(): Steps<Zone> {
  const group = new Group();
  const room = buildRoom({ width: 13.6, depth: 10.6, height: 5.1, perforated: [8, 9] });
  group.add(room.group);
  yield;

  const spots = ROWS.flatMap((z) => Array.from({ length: PER_ROW }, (_, i) => ({ x: (i - (PER_ROW - 1) / 2) * W + 0.8, z })));
  const matrices = spots.map((s) => new Matrix4().makeTranslation(s.x, 0, s.z));
  group.add(cabinet().instances(matrices, true));
  const glass = new MeshPhysicalMaterial({ color: '#ffd9c4', transparent: true, opacity: 0.13, roughness: 0.04, metalness: 0, clearcoat: 1, depthWrite: false });
  group.add(instanced(new RoundedBoxGeometry(W - 0.13, H - 0.28, 0.022, 2, 0.01), glass, spots.map((s) => new Matrix4().makeTranslation(s.x, H / 2, s.z + D / 2))));
  for (const z of ROWS) group.add(contact(PER_ROW * W, D, 0.8, z, 0.7));

  yield;
  const pipes = loop().mesh();
  pipes.position.x = 0.8;
  group.add(pipes);
  for (const z of ROWS) {
    const unit = coolantUnit().mesh();
    unit.position.set(-5.2, 0, z - 0.04);
    group.add(unit, contact(0.9, 1.5, -5.2, z, 0.5));
    yield;
  }

  const screen = metrics();
  screen.mesh.position.set(1.3, 3.52, -room.depth / 2 + 0.1);
  const bezel = new Parts().box('metal', [6.8, 2.9, 0.08], [1.3, 3.52, -room.depth / 2 + 0.03], '#1a1b1e', { bevel: 0.03 }).mesh(false);
  group.add(bezel, screen.mesh);

  yield;
  const leds = ledField(spots.flatMap((s) => Array.from({ length: 24 }, (_, i) => ({
    matrix: new Matrix4().makeTranslation(s.x - 0.3 + (i % 2) * 0.6, 0.32 + Math.floor(i / 2) * 0.198 - 0.07, s.z + D / 2 - 0.22),
    color: i % 7 === 3 ? '#ffb020' : '#3dff8e',
  }))));
  group.add(leds.mesh);

  // warm light spilling out of the cabinets onto the floor
  const spills = ROWS.map((z) => {
    const m = spill(PER_ROW * W + 0.6, 2.1);
    m.position.set(0.8, 0.02, z + D / 2 + 1.02);
    group.add(m);
    return m.material as MeshBasicMaterial;
  });
  let glow = 0.3;

  yield;
  const people = yield* peopleSteps([
    { ...onShift(CREW.kim), pose: 'tablet', at: [2.6, 3.95], turn: 1.2, angle: 0.6 },
  ]);
  group.add(people.group);

  const boxes = hitBoxes([W, H, D], spots.map((s) => new Matrix4().makeTranslation(s.x, H / 2, s.z)));
  group.add(boxes);
  let blink = 0, paint = 0;
  return {
    group,
    picks: [people.pick, {
      mesh: boxes,
      distance: 5.6,
      info: (i) => ({ title: `TRN-CAB-${String(i + 1).padStart(3, '0')}`, detail: 'Training Aperture 3', note: "Today's batch: 1.2M customer selfies", hot: true }),
    }],
    view: { target: [0, 0.8, 0.2], radius: 25, theta: 0.5, phi: 1.15 },
    update(now, dt) {
      spills.forEach((m, i) => { m.opacity = glow * (1 + 0.16 * Math.sin(now / 700 + i)); });
      if ((blink += dt) > 0.09) { blink = 0; leds.blink(26); }
      if ((paint += dt) > 0.12) { paint = 0; screen.draw(now / 1000); }
    },
    setTheme(t) {
      room.setTheme(t);
      glow = t === 'dark' ? 0.75 : 0.34;
      for (const m of spills) m.opacity = glow;
    },
  };
}
