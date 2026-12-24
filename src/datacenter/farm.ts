/** Growth operations: walls of phones passing identity checks, and the people minding them. */
import {
  Group, InstancedBufferAttribute, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, ShapeGeometry, Shape,
  type InstancedMesh,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { faceUrl } from '../lib/faces';
import { hash } from '../lib/math';
import { CREW } from '../lib/staff';
import type { Steps } from '../lib/steps';
import { canvas, contact, hitBoxes, instanced, Parts, place, texture, type Zone } from './kit';
import { onShift, peopleSteps, type Resident } from './people';
import { buildRoom } from './room';

const NAMES = ['Ana R.', 'Marcus T.', 'Li W.', 'Oskar B.', 'Fatou D.', 'Hana S.', 'Diego P.', 'Yara K.'] as const;
const CLIENTS = ['Kestrelpay', 'Northvale', 'Lumora', 'Tandemly'] as const;
const COLS = 5, TILES = 15, FACES = 10, TW = 132, TH = 272;

type G2 = CanvasRenderingContext2D;

function pill(g: G2, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

/** Draws one phone screen into the atlas: a selfie check, or the moment it passes. */
function drawScreen(g: G2, tile: number, portrait: CanvasImageSource | null): void {
  const x = (tile % COLS) * TW, y = Math.floor(tile / COLS) * TH;
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.rect(0, 0, TW, TH);
  g.clip();
  const passed = tile >= FACES;
  g.fillStyle = passed ? '#f7f6f4' : '#121316';
  g.fillRect(0, 0, TW, TH);
  g.fillStyle = passed ? '#9a9a9f' : '#7b7b82';
  g.font = '600 10px "Geist Variable", system-ui, sans-serif';
  g.fillText('9:41', 12, 19);
  pill(g, TW / 2 - 17, 9, 34, 11, 6, '#000');
  if (passed) {
    pill(g, 24, 74, 84, 84, 42, '#dff3e6');
    pill(g, 35, 85, 62, 62, 31, '#1b8a4a');
    g.strokeStyle = '#fff';
    g.lineWidth = 7;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(53, 117); g.lineTo(62, 126); g.lineTo(80, 106);
    g.stroke();
    g.textAlign = 'center';
    g.fillStyle = '#111';
    g.font = '600 16px "Geist Variable", system-ui, sans-serif';
    g.fillText('Verified', TW / 2, 186);
    g.fillStyle = '#8b8b91';
    g.font = '11px "Geist Variable", system-ui, sans-serif';
    g.fillText(`Account ${48210 + tile * 977}`, TW / 2, 204);
    pill(g, 16, 228, 100, 26, 9, '#111');
  } else {
    g.fillStyle = '#f2f2f2';
    g.font = '600 12px "Geist Variable", system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(['Look straight ahead', 'Turn slightly left', 'Blink', 'Hold still'][tile % 4] ?? '', TW / 2, 46);
    g.save();
    g.beginPath();
    g.ellipse(TW / 2, 136, 46, 60, 0, 0, 7);
    g.fillStyle = '#2a2c31';
    g.fill();
    g.clip();
    if (portrait) g.drawImage(portrait, TW / 2 - 76, 62, 152, 152);
    g.restore();
    g.lineWidth = 4;
    g.strokeStyle = '#33353b';
    g.beginPath();
    g.ellipse(TW / 2, 136, 49, 63, 0, 0, 7);
    g.stroke();
    g.strokeStyle = '#ff5a1f';
    g.beginPath();
    g.ellipse(TW / 2, 136, 49, 63, 0, -Math.PI / 2, -Math.PI / 2 + 1.2 + (tile % 5) * 1.05);
    g.stroke();
    pill(g, 16, 228, 100, 26, 9, '#ff5a1f');
  }
  g.restore();
}

function phoneAtlas(): MeshBasicMaterial {
  const [c, g] = canvas(COLS * TW, Math.ceil(TILES / COLS) * TH);
  for (let i = 0; i < TILES; i++) drawScreen(g, i, null);
  const map = texture(c);
  for (let i = 0; i < FACES; i++) {
    void faceUrl(hash(`farm-${i}`)).then((url) => {
      const img = new Image();
      img.onload = () => { drawScreen(g, i, img); map.needsUpdate = true; };
      img.src = url;
    });
  }
  const m = new MeshBasicMaterial({ map });
  const rows = Math.ceil(TILES / COLS);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float tile;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vMapUv = (uv + vec2(mod(tile + 0.5, ${COLS}.0) - 0.5, ${rows - 1}.0 - floor((tile + 0.5) / ${COLS}.0))) / vec2(${COLS}.0, ${rows}.0);`);
  };
  return m;
}

function phoneBody(): Parts {
  const p = new Parts();
  p.box('metal', [0.335, 0.68, 0.034], [0, 0, 0], '#3b3e45', { bevel: 0.016 });
  p.box('rubber', [0.318, 0.663, 0.006], [0, 0, 0.0155], '#050506', { bevel: 0.0025 });
  // cradle and charging lead
  p.box('paint', [0.22, 0.05, 0.11], [0, -0.345, 0.012], '#c3c6cb', { bevel: 0.012 });
  p.cable('rubber', [[0, -0.33, -0.01], [0.02, -0.36, -0.1], [0.08, -0.34, -0.17], [0.1, -0.2, -0.2]], 0.009, '#f3f1ee', 10, 5);
  return p;
}

function screenShape(w: number, h: number, r: number): ShapeGeometry {
  const s = new Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const g = new ShapeGeometry(s, 6);
  const p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}

function dashboard(node: number): Mesh {
  const [c, g] = canvas(512, 300);
  g.fillStyle = '#0f1013';
  g.fillRect(0, 0, 512, 300);
  g.fillStyle = '#ff5a1f';
  g.fillRect(0, 0, 512, 34);
  g.fillStyle = '#fff';
  g.font = '600 17px "Geist Mono Variable", ui-monospace, monospace';
  g.fillText(`ACCOUNT FACTORY  node-${node + 1}`, 14, 23);
  g.font = '15px "Geist Mono Variable", ui-monospace, monospace';
  for (let i = 0; i < 11; i++) {
    const retry = (i + node) % 4 === 2;
    g.fillStyle = '#6d7077';
    g.fillText(`acct_${48210 + node * 97 + i}`, 14, 62 + i * 21);
    g.fillStyle = retry ? '#ffb020' : '#57e08f';
    g.fillText(retry ? 'retry' : 'PASS', 136, 62 + i * 21);
    g.fillStyle = '#a9abb1';
    g.fillText((CLIENTS[(i + node) % 4] ?? '').toLowerCase(), 206, 62 + i * 21);
  }
  for (let i = 0; i < 12; i++) {
    const v = 30 + ((i * 37 + node * 53) % 90);
    g.fillStyle = i === 11 ? '#ff5a1f' : '#33363d';
    g.fillRect(330 + i * 14, 270 - v, 9, v);
  }
  g.fillStyle = '#f2f2f2';
  g.font = '600 30px "Geist Variable", system-ui, sans-serif';
  g.fillText(String(380 + node * 17), 330, 88);
  g.fillStyle = '#6d7077';
  g.font = '14px "Geist Variable", system-ui, sans-serif';
  g.fillText('accounts opened today', 330, 110);
  return new Mesh(new PlaneGeometry(1.14, 0.668), new MeshBasicMaterial({ map: texture(c) }));
}

function desk(): Parts {
  const p = new Parts();
  p.box('paint', [2.05, 0.05, 1.0], [0, 0.92, 0], '#efece8', { bevel: 0.018 });
  p.box('paint', [2.0, 0.36, 0.024], [0, 0.72, -0.42], '#dcd8d3');
  for (const s of [-1, 1]) {
    p.box('metal', [0.05, 0.9, 0.05], [s * 0.96, 0.45, -0.4], '#9ba0a8');
    p.box('metal', [0.05, 0.9, 0.05], [s * 0.96, 0.45, 0.4], '#9ba0a8');
    p.box('metal', [0.05, 0.05, 0.8], [s * 0.96, 0.06, 0], '#9ba0a8');
  }
  // monitor, stand, keyboard, mouse, tower, mug
  p.box('metal', [1.2, 0.73, 0.035], [0, 1.52, -0.2], '#1b1c20', { bevel: 0.012 });
  p.box('metal', [0.07, 0.32, 0.03], [0, 1.12, -0.24], '#8b9098');
  p.box('metal', [0.34, 0.018, 0.22], [0, 0.955, -0.22], '#8b9098', { bevel: 0.006 });
  p.box('paint', [0.6, 0.022, 0.2], [-0.04, 0.958, 0.2], '#d8d9dc', { bevel: 0.008 });
  for (let r = 0; r < 4; r++) for (let k = 0; k < 13; k++) p.box('paint', [0.036, 0.012, 0.036], [-0.305 + k * 0.044, 0.974, 0.135 + r * 0.044], (r + k) % 11 === 5 ? '#ff5a1f' : '#f7f6f4', { bevel: 0.004 });
  p.box('paint', [0.07, 0.03, 0.11], [0.42, 0.962, 0.2], '#f7f6f4', { bevel: 0.012 });
  p.rod('paint', 0.042, 0.1, [0.72, 0.998, 0.12], '#ff5a1f');
  p.ring('paint', 0.03, 0.008, [0.77, 1.0, 0.12], '#ff5a1f', { sides: 14 });
  p.box('paint', [0.22, 0.48, 0.5], [0.78, 0.33, -0.1], '#24262b', { bevel: 0.015 });
  p.box('glow', [0.012, 0.36, 0.006], [0.78, 0.33, 0.153], '#ff6a2b', { gain: 1.5 });
  p.cable('rubber', [[0, 1.3, -0.24], [0.1, 1.0, -0.36], [0.3, 0.7, -0.47], [0.7, 0.5, -0.38]], 0.012, '#1a1b1e', 16, 6);
  return p;
}

function chair(): Parts {
  const p = new Parts();
  p.box('rubber', [0.56, 0.1, 0.54], [0, 0.56, 0], '#2b2e35', { bevel: 0.04 });
  p.box('rubber', [0.52, 0.62, 0.08], [0, 0.98, 0.27], '#2b2e35', { bevel: 0.035, rot: [0.1, 0, 0] });
  p.rod('metal', 0.03, 0.36, [0, 0.34, 0], '#9ba0a8');
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    p.box('metal', [0.3, 0.035, 0.045], [Math.cos(a) * 0.15, 0.13, Math.sin(a) * 0.15], '#8b9098', { rot: [0, -a, 0], bevel: 0.01 });
    p.rod('rubber', 0.045, 0.04, [Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3], '#17181b', 'x');
  }
  return p;
}

/** Shelves for one wall, built along x and facing +z. */
function shelving(cols: number, rows: number, y0: number, dy: number, dx: number): Parts {
  const p = new Parts(), w = cols * dx + 0.16;
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * dy - 0.385;
    p.box('paint', [w, 0.028, 0.42], [0, y, 0.14], '#e4e1dd', { bevel: 0.008 });
    p.box('glow', [w - 0.06, 0.008, 0.008], [0, y - 0.016, 0.33], '#ffb48a', { gain: 1.15 });
    p.box('rubber', [w - 0.3, 0.05, 0.06], [0, y + 0.036, -0.02], '#25272c', { bevel: 0.008 });
    for (let i = 0; i < cols; i += 2) p.box('glow', [0.02, 0.008, 0.004], [(i - (cols - 1) / 2) * dx, y + 0.044, 0.012], '#46e58d', { gain: 1.6 });
  }
  for (let i = 0; i <= 4; i++) p.box('metal', [0.045, rows * dy + 0.2, 0.05], [-w / 2 + (i * w) / 4, y0 - 0.385 + (rows * dy) / 2, -0.05], '#a9aeb6');
  return p;
}

export function* farmSteps(): Steps<Zone> {
  const group = new Group();
  const room = buildRoom({ width: 13, depth: 10, height: 4.6 });
  group.add(room.group);
  yield;

  const ROWS = 5, DY = 0.8, DX = 0.42, Y0 = 0.86;
  const backCols = 28, sideCols = 20;
  const slots: Matrix4[] = [];
  const wall = (cols: number, x: number, z: number, ry: number): void => {
    const shelves = shelving(cols, ROWS, Y0, DY, DX).mesh();
    shelves.position.set(x, 0, z);
    shelves.rotation.y = ry;
    group.add(shelves);
    const base = place(x, 0, z, ry);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < cols; c++) slots.push(base.clone().multiply(place((c - (cols - 1) / 2) * DX, Y0 + r * DY, 0.16, 0, 1, -0.13)));
  };
  wall(backCols, 0.3, -room.depth / 2 + 0.12, 0);
  yield;
  wall(sideCols, -room.width / 2 + 0.12, 0.35, Math.PI / 2);
  yield;
  group.add(phoneBody().instances(slots, false));
  yield;

  const screens: InstancedMesh = instanced(screenShape(0.3, 0.63, 0.026), phoneAtlas(), slots.map((m) => m.clone().multiply(new Matrix4().makeTranslation(0, 0, 0.0195))));
  const tiles = new Float32Array(slots.length).map((_, i) => ((i * 7) % 9 === 0 ? FACES + (i % (TILES - FACES)) : (i * 3 + Math.floor(i / 7)) % FACES));
  const tileAttr = new InstancedBufferAttribute(tiles, 1);
  screens.geometry.setAttribute('tile', tileAttr);
  screens.receiveShadow = false;
  group.add(screens);

  const desks: Matrix4[] = [];
  const chairs: Matrix4[] = [];
  const views: Mesh[] = [];
  [-0.9, 2.5].forEach((z, row) => {
    for (let i = 0; i < 4; i++) {
      const x = -2.7 + i * 2.35;
      desks.push(place(x, 0, z));
      if (!(row === 1 && i === 1) && !(row === 0 && i === 2)) chairs.push(place(x + 0.08 * (i - 1), 0, z + 0.95, 0.25 * Math.sin(i * 3 + row)));
      const s = dashboard(row * 4 + i);
      s.position.set(x, 1.52, z - 0.18);
      group.add(s, contact(2, 1, x, z, 0.32));
      views.push(s);
    }
  });
  yield;
  group.add(desk().instances(desks, true), chair().instances(chairs, true));
  yield;

  const seat = (x: number, z: number, angle: number): Pick<Resident, 'pose' | 'at' | 'turn' | 'angle'> => {
    const c = chair().mesh();
    c.position.set(x, 0, z + 0.95);
    group.add(c);
    return { pose: 'sit', at: [x, z + 0.98], turn: Math.PI, angle };
  };
  yield;
  const people = yield* peopleSteps([
    { ...onShift(CREW.jules), ...seat(-2.7 + 2.35, 2.5, 1.1) },
    { ...onShift(CREW.noor), ...seat(-2.7 + 4.7, -0.9, 0.7) },
    { ...onShift(CREW.andrea), pose: 'stand', at: [5.4, 0.9], turn: -0.5, angle: 0.1 },
  ]);
  group.add(people.group);

  // rug, to break up the floor
  const rug = new Mesh(new RoundedBoxGeometry(10.4, 0.02, 6.4, 2, 0.01), new MeshStandardMaterial({ color: '#d9cfc5', roughness: 1 }));
  rug.position.set(0.85, 0.006, 1.3);
  rug.receiveShadow = true;
  group.add(rug);

  const phones = hitBoxes([0.36, 0.74, 0.14], slots);
  const monitors = hitBoxes([2, 1.9, 1], desks.map((m) => m.clone().multiply(new Matrix4().makeTranslation(0, 0.95, 0))));
  group.add(phones, monitors);
  let swap = 0;
  return {
    group,
    picks: [
      people.pick,
      {
        mesh: phones, distance: 3.6,
        angle: (i) => (slots[i]!.elements[12]! < -5.8 ? 0.9 : 0.34), // the side wall is seen from the right
        info: (i) => ({ title: `Device #${4000 + i}`, detail: `Synthetic applicant "${NAMES[i % NAMES.length]}"`, note: `KYC passed at ${CLIENTS[i % CLIENTS.length]}`, hot: true }),
      },
      { mesh: monitors, distance: 5, info: (i) => ({ title: `Operator node ${i + 1}`, detail: 'Account factory', note: `${380 + i * 17} accounts opened today` }) },
    ],
    view: { target: [0, 0.75, 0.2], radius: 23.4, theta: 0.5, phi: 1.16 },
    update(_now, dt) {
      if ((swap += dt) < 0.1) return;
      swap = 0;
      for (let k = 0; k < 3; k++) {
        const i = Math.floor(Math.random() * tiles.length);
        tiles[i] = Math.random() < 0.2 ? FACES + Math.floor(Math.random() * (TILES - FACES)) : Math.floor(Math.random() * FACES);
      }
      tileAttr.needsUpdate = true;
    },
    setTheme(t) {
      room.setTheme(t);
      (rug.material as MeshStandardMaterial).color.set(t === 'dark' ? '#3b3733' : '#d9cfc5');
    },
  };
}
