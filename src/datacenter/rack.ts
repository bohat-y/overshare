/** Server rack: a frame plus modules, each with real depth, drives, fans, ports and cables. */
import { BoxGeometry, BufferGeometry, Color, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, type IUniform } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, type Rng } from '../lib/math';
import type { Steps } from '../lib/steps';
import { instanced, Parts } from './kit';

export const RACK = { width: 0.98, height: 2.46, depth: 1.24 } as const;
const U = 0.0525;
const FACE = 0.78;
const FRONT = RACK.depth / 2 - 0.07;

type Kind = 'gpu' | 'node' | 'store' | 'switch' | 'ups' | 'blank';
type Slot = readonly [Kind, number];
interface Led { x: number; y: number; z: number; color: string }
interface Fan { x: number; y: number; z: number; r: number }

const GREEN = '#3dff8e', AMBER = '#ffb020', BLUE = '#4da3ff', ORANGE = '#ff5a1f';

export const LAYOUTS: readonly (readonly Slot[])[] = [
  [['ups', 3], ['gpu', 5], ['gpu', 5], ['gpu', 5], ['gpu', 5], ['gpu', 5], ['blank', 1], ['node', 1], ['node', 1], ['node', 1], ['node', 1], ['store', 2], ['store', 2], ['blank', 1], ['switch', 1], ['blank', 2], ['switch', 1]],
  [['ups', 3], ['store', 2], ['store', 2], ['store', 2], ['store', 2], ['store', 2], ['store', 2], ['store', 2], ['blank', 1], ['node', 1], ['node', 1], ['node', 1], ['node', 1], ['node', 1], ['node', 1], ['gpu', 5], ['gpu', 5], ['blank', 1], ['switch', 1], ['blank', 2], ['switch', 1]],
  [['blank', 2], ['gpu', 5], ['gpu', 5], ['gpu', 5], ['gpu', 5], ['gpu', 5], ['gpu', 5], ['blank', 1], ['node', 1], ['node', 1], ['node', 1], ['blank', 2], ['switch', 1], ['blank', 2], ['switch', 1]],
];

export interface RackModel { parts: Parts; leds: Led[]; fans: Fan[] }

function buildModule(parts: Parts, kind: Kind, units: number, y0: number, r: Rng, leds: Led[], fans: Fan[]): void {
  const h = units * U, y = y0 + h / 2, z = FRONT;
  const led = (x: number, ly: number, color: string): void => { leds.push({ x, y: ly, z: z + 0.012, color }); };
  const chassis = (color: string, inset = 0): void => {
    parts.box('metal', [FACE, h - 0.006, 0.84], [0, y, z - 0.42 - inset], color);
  };
  const ears = (color: string): void => {
    for (const s of [-1, 1]) {
      parts.box('metal', [0.028, h - 0.008, 0.022], [s * (FACE / 2 + 0.01), y, z], color);
      if (units > 1) parts.box('metal', [0.012, h * 0.62, 0.03], [s * (FACE / 2 - 0.022), y, z + 0.022], '#aab0b8', { bevel: 0.005 });
    }
  };

  if (kind === 'gpu') {
    chassis('#23252a', 0.03);
    ears('#33363c');
    parts.box('metal', [FACE, 0.012, 0.05], [0, y0 + h - 0.012, z - 0.02], '#3c4047');
    parts.box('metal', [FACE, 0.012, 0.05], [0, y0 + 0.012, z - 0.02], '#3c4047');
    parts.box('glow', [0.1, 0.007, 0.004], [-FACE / 2 + 0.1, y0 + 0.012, z + 0.006], ORANGE, { gain: 1.4 });
    const n = 4, step = (FACE - 0.1) / n, radius = Math.min(step, h - 0.03) / 2 - 0.008;
    for (let i = 0; i < n; i++) {
      const x = -FACE / 2 + 0.05 + step * (i + 0.5);
      parts.rod('rubber', radius, 0.012, [x, y, z - 0.034], '#08090a', 'z', 24);
      parts.ring('metal', radius, 0.007, [x, y, z - 0.004], '#4b4f57', { sides: 26 });
      parts.ring('metal', radius * 0.62, 0.0028, [x, y, z + 0.002], '#6c717a', { sides: 22 });
      parts.box('metal', [radius * 2, 0.004, 0.004], [x, y, z + 0.002], '#6c717a', { rot: [0, 0, Math.PI / 4] });
      parts.box('metal', [radius * 2, 0.004, 0.004], [x, y, z + 0.002], '#6c717a', { rot: [0, 0, -Math.PI / 4] });
      fans.push({ x, y, z: z - 0.018, r: radius * 0.94 });
    }
    led(FACE / 2 - 0.05, y0 + h - 0.012, GREEN);
    led(FACE / 2 - 0.075, y0 + h - 0.012, r() < 0.2 ? ORANGE : GREEN);
  } else if (kind === 'node') {
    chassis('#2c2f35');
    ears('#3d4148');
    for (let i = 0; i < 8; i++) {
      const x = -0.29 + i * 0.073;
      parts.box('metal', [0.066, h - 0.016, 0.014], [x, y, z + 0.004], '#15171a');
      parts.box('metal', [0.05, 0.005, 0.008], [x - 0.004, y + h / 2 - 0.016, z + 0.012], '#7b818a');
      led(x + 0.024, y - 0.01, r() < 0.9 ? GREEN : AMBER);
    }
    parts.box('paint', [0.05, h - 0.02, 0.012], [0.325, y, z + 0.004], '#565b63');
    led(0.325, y, BLUE);
  } else if (kind === 'store') {
    chassis('#262930');
    ears('#3d4148');
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4; i++) {
        const w = 0.176, ch = (h - 0.014) / 3, x = -0.276 + i * 0.184, cy = y0 + 0.007 + ch * (row + 0.5);
        parts.box('metal', [w, ch - 0.004, 0.016], [x, cy, z + 0.004], '#17191d', { bevel: 0.003 });
        parts.box('metal', [w * 0.6, 0.004, 0.006], [x - 0.018, cy + 0.006, z + 0.014], '#59606a');
        parts.box('metal', [w * 0.6, 0.004, 0.006], [x - 0.018, cy - 0.006, z + 0.014], '#59606a');
        parts.box('paint', [0.016, ch - 0.012, 0.01], [x + 0.05, cy, z + 0.014], '#ff5a1f');
        led(x + 0.076, cy, r() < 0.94 ? GREEN : AMBER);
      }
    }
  } else if (kind === 'switch') {
    chassis('#1b1d21');
    ears('#3d4148');
    for (let i = 0; i < 24; i++) {
      const x = -0.33 + i * 0.0262;
      for (const s of [-1, 1]) {
        parts.box('rubber', [0.019, 0.015, 0.006], [x, y + s * 0.0105, z + 0.001], '#030303');
        if (r() < 0.45) led(x, y + s * 0.0215, r() < 0.88 ? GREEN : AMBER);
      }
    }
    parts.box('paint', [0.05, h - 0.012, 0.01], [0.345, y, z + 0.004], ORANGE);
    // patch leads droop, then run into the vertical manager on the right
    const colors = [ORANGE, '#2f74d0', '#e9b93e', '#e7e5e2', '#1f2125'];
    for (let i = 0; i < 13; i++) {
      const x = -0.32 + i * 0.048, sag = 0.05 + r() * 0.07, out = 0.05 + r() * 0.045;
      parts.cable('rubber', [
        [x, y - 0.01, z + 0.004], [x + 0.004, y - 0.016, z + out], [x + 0.05 + r() * 0.05, y - sag, z + out + 0.012],
        [0.37, y - sag - 0.03 - i * 0.002, z + 0.05], [0.44, y - sag - 0.12, z + 0.02],
      ], 0.0062, colors[Math.floor(r() * colors.length)] ?? ORANGE, 14, 5);
    }
  } else if (kind === 'ups') {
    chassis('#202226');
    ears('#3d4148');
    parts.box('paint', [FACE - 0.03, h - 0.02, 0.016], [0, y, z + 0.004], '#2a2d32', { bevel: 0.004 });
    for (let i = 0; i < 15; i++) parts.box('rubber', [0.012, h - 0.06, 0.004], [-0.02 + i * 0.024, y, z + 0.013], '#0b0c0e');
    parts.box('glow', [0.17, h - 0.07, 0.004], [-0.22, y, z + 0.014], '#ff8a4c', { gain: 0.95 });
    parts.box('rubber', [0.11, 0.01, 0.003], [-0.235, y + 0.015, z + 0.0175], '#4a1c06');
    parts.box('rubber', [0.07, 0.01, 0.003], [-0.255, y - 0.012, z + 0.0175], '#4a1c06');
  } else {
    parts.box('metal', [FACE, h - 0.006, 0.02], [0, y, z - 0.01], '#1d1f23');
    for (let i = 0; i < units * 2; i++) parts.box('rubber', [FACE - 0.14, 0.006, 0.004], [0, y0 + (i + 0.5) * (h / (units * 2)), z + 0.001], '#08090a');
  }
}

export function* rackSteps(layout: readonly Slot[], seed: number): Steps<RackModel> {
  const parts = new Parts(), leds: Led[] = [], fans: Fan[] = [], r = rng(seed);
  let u = 0;
  for (const [kind, units] of layout) {
    buildModule(parts, kind, units, 0.13 + u * U, r, leds, fans);
    u += units;
    yield;
  }
  // rails with square holes on both sides of the equipment
  for (const s of [-1, 1]) {
    parts.box('metal', [0.034, 2.22, 0.02], [s * (FACE / 2 + 0.03), 1.24, FRONT - 0.014], '#5a5f67');
    for (let i = 0; i < 42; i++) parts.box('rubber', [0.011, 0.011, 0.004], [s * (FACE / 2 + 0.036), 0.16 + i * U, FRONT - 0.003], '#0b0c0d');
  }
  return { parts, leds, fans };
}

/** Outer cabinet. It is the only part that casts shadows, which keeps them cheap. */
export function buildCabinet(): Parts {
  const { width: w, height: h, depth: d } = RACK;
  const p = new Parts(), shell = '#26282d', edge = '#383b42';
  for (const s of [-1, 1]) {
    p.box('paint', [0.03, h - 0.12, d - 0.05], [s * (w / 2 - 0.016), h / 2 + 0.03, 0], shell);
    p.box('paint', [0.05, h - 0.02, 0.05], [s * (w / 2 - 0.026), h / 2, d / 2 - 0.028], edge, { bevel: 0.008 });
    p.box('paint', [0.05, h - 0.02, 0.05], [s * (w / 2 - 0.026), h / 2, -d / 2 + 0.028], edge, { bevel: 0.008 });
    // side panel seams and latch
    p.box('metal', [0.004, 0.008, d - 0.16], [s * (w / 2), h * 0.52, 0], '#14161a');
    p.box('metal', [0.012, 0.09, 0.03], [s * (w / 2 + 0.002), h * 0.57, 0.3], '#8b9199', { bevel: 0.004 });
  }
  p.box('paint', [w, 0.1, d], [0, 0.05, 0], '#1b1d21', { bevel: 0.012 });
  p.box('paint', [w, 0.07, d], [0, h - 0.035, 0], edge, { bevel: 0.014 });
  p.box('paint', [w - 0.06, h - 0.2, 0.02], [0, h / 2, -d / 2 + 0.03], '#17191d');
  // brand plate and roof fans
  p.box('glow', [0.17, 0.022, 0.004], [-w / 2 + 0.17, h - 0.036, d / 2 + 0.001], ORANGE, { gain: 1.1 });
  for (const x of [-0.22, 0.22]) {
    for (const z of [-0.28, 0.12]) {
      p.rod('rubber', 0.15, 0.01, [x, h + 0.001, z], '#0a0b0d', 'y', 24);
      for (const k of [0.15, 0.1, 0.05]) p.ring('metal', k, 0.005, [x, h + 0.008, z], '#6a6f78', { rot: [Math.PI / 2, 0, 0], sides: 24 });
    }
  }
  p.box('metal', [0.3, 0.05, 0.16], [0, h + 0.02, 0.44], '#4a4e56', { bevel: 0.01 });
  // vertical cable manager
  p.box('rubber', [0.05, h - 0.3, 0.05], [w / 2 - 0.075, h / 2, d / 2 - 0.05], '#121316');
  return p;
}

/** Fan blades spin in the vertex shader, so hundreds of them cost nothing on the CPU. */
export function fanMaterial(time: IUniform<number>): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: '#4c5159', metalness: 0.3, roughness: 0.5 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `
        vec3 transformed = position;
        #ifdef USE_INSTANCING
          float a = uTime * (9.0 + fract(instanceMatrix[3][0] * 7.3 + instanceMatrix[3][1] * 3.1) * 5.0);
          transformed.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * transformed.xy;
        #endif`);
  };
  return m;
}

export function bladeGeometry(): BufferGeometry {
  const list: BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const g = new BoxGeometry(0.36, 0.78, 0.03);
    g.rotateY(0.6);
    g.translate(0.08, 0.55, 0);
    g.rotateZ((i / 7) * Math.PI * 2);
    list.push(g);
  }
  const hub = new BoxGeometry(0.42, 0.42, 0.14);
  list.push(hub);
  const merged = mergeGeometries(list);
  if (!merged) throw new Error('fan blades could not be merged');
  return merged;
}

export interface LedField { mesh: InstancedMesh; blink(count: number): void }

/** Status lights. Values above 1 are picked up by the bloom pass. */
export function ledField(leds: readonly { matrix: Matrix4; color: string }[], gain = 2.2): LedField {
  const mesh = instanced(new BoxGeometry(0.011, 0.008, 0.004), new MeshBasicMaterial({ toneMapped: false }), leds.map((l) => l.matrix));
  const base = leds.map((l) => new Color(l.color).multiplyScalar(gain));
  base.forEach((c, i) => mesh.setColorAt(i, c));
  const c = new Color();
  return {
    mesh,
    blink(count) {
      if (!base.length || !mesh.instanceColor) return;
      for (let k = 0; k < count; k++) {
        const i = Math.floor(Math.random() * base.length);
        mesh.setColorAt(i, c.copy(base[i]!).multiplyScalar(Math.random() < 0.55 ? 1 : 0.12));
      }
      mesh.instanceColor.needsUpdate = true;
    },
  };
}

/** A set of racks with their lights and fans. `spots` are positions on the floor, facing +z. */
export function* rackFieldSteps(spots: readonly { x: number; z: number; layout: number }[], time: IUniform<number>): Steps<{ group: Group; leds: LedField }> {
  const group = new Group();
  const at = (s: { x: number; z: number }): Matrix4 => new Matrix4().makeTranslation(s.x, 0, s.z);
  group.add(buildCabinet().instances(spots.map(at), true));
  const leds: { matrix: Matrix4; color: string }[] = [];
  const fans: Matrix4[] = [];
  for (const [k, layout] of LAYOUTS.entries()) {
    yield;
    const mine = spots.filter((s) => s.layout === k);
    if (!mine.length) continue;
    const model = yield* rackSteps(layout, 11 + k * 7);
    group.add(model.parts.instances(mine.map(at)));
    for (const s of mine) {
      for (const l of model.leds) leds.push({ matrix: new Matrix4().makeTranslation(s.x + l.x, l.y, s.z + l.z), color: l.color });
      for (const f of model.fans) fans.push(new Matrix4().makeScale(f.r, f.r, f.r * 0.4).setPosition(s.x + f.x, f.y, s.z + f.z));
    }
  }
  yield;
  const field = ledField(leds);
  yield;
  group.add(field.mesh, instanced(bladeGeometry(), fanMaterial(time), fans));
  return { group, leds: field };
}
