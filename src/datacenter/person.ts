/** A small full-body character: the portrait bust on a simple body. */
import { CapsuleGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, type Material } from 'three';
import type { Steps } from '../lib/steps';
import { characterSteps } from '../three/character';
import { loft, type LoftPoint } from '../three/sculpt';

export type Pose = 'stand' | 'tablet' | 'sit';

function limb(points: readonly (readonly [number, number, number])[], r0: number, r1: number, mat: Material): Mesh {
  const steps = 14, pts: LoftPoint[] = [];
  const v = points.map((p) => new Vector3(...p));
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (v.length - 1), k = Math.min(v.length - 2, Math.floor(t)), f = t - k;
    const r = r0 + (r1 - r0) * (i / steps);
    pts.push({ p: v[k]!.clone().lerp(v[k + 1]!, f), out: new Vector3(0, 0.2, 1).normalize(), h: r, d: r });
  }
  const m = new Mesh(loft(pts, 12), mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function* personSteps(seed: number, pose: Pose, height = 1.9): Steps<Group> {
  const c = yield* characterSteps(seed, { detail: 0.6 });
  yield;
  const body = new Group();
  body.add(c.group);
  const cloth = c.cloth;
  const trousers = new MeshStandardMaterial({ color: '#2b2f38', roughness: 0.9 });
  const skin = new MeshStandardMaterial({ color: c.skin, roughness: 0.6 });
  const shoes = new MeshStandardMaterial({ color: '#f2eee8', roughness: 0.7 });
  const put = (m: Mesh, x: number, y: number, z: number): Mesh => {
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    body.add(m);
    return m;
  };

  const trunk = put(new Mesh(new CapsuleGeometry(0.98, 1.9, 8, 28), cloth), 0, -3.5, -0.08);
  trunk.scale.set(1, 1, 0.62);
  // the seat of the trousers wraps the bottom of the trunk, so the waist is one clean line
  const seat = put(new Mesh(new SphereGeometry(1, 28, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), trousers), 0, -4.5, -0.08);
  seat.scale.set(1.02, 1, 0.645);
  const sitting = pose === 'sit', hip = -4.9, foot = sitting ? -7.4 : -8.6;
  for (const s of [-1, 1]) {
    const x = s * 0.46;
    body.add(sitting
      ? limb([[x, hip, 0], [x * 1.1, hip - 0.1, 1.9], [x * 1.1, foot + 0.3, 2]], 0.5, 0.34, trousers)
      : limb([[x, hip + 0.2, -0.05], [x * 1.05, -6.6, 0.02], [x * 1.08, foot + 0.3, -0.05]], 0.52, 0.34, trousers));
    const shoe = put(new Mesh(new CapsuleGeometry(0.3, 0.55, 6, 16), shoes), x * 1.1, foot + 0.18, sitting ? 2.3 : 0.24);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1, 1, 0.72);
    const busy = pose !== 'stand';
    const hand: [number, number, number] = busy ? [s * 0.52, -3.5, 1.95] : [s * 1.42, -5.15, 0.3];
    const elbow: [number, number, number] = busy ? [s * 1.42, -3.85, 0.45] : [s * 1.46, -3.8, -0.05];
    body.add(limb([[s * 1.2, -2.35, -0.12], elbow, hand], 0.3, 0.2, cloth));
    put(new Mesh(new CapsuleGeometry(0.2, 0.12, 6, 14), skin), hand[0], hand[1], hand[2] + 0.1);
  }
  if (pose === 'tablet') {
    const slab = put(new Mesh(new CapsuleGeometry(0.06, 0.9, 4, 8), new MeshStandardMaterial({ color: '#15171a', roughness: 0.3, metalness: 0.4 })), 0, -3.35, 2.15);
    slab.scale.set(12, 1, 1);
    slab.rotation.x = -0.7;
  }
  // lanyard and badge
  const badge = put(new Mesh(new CapsuleGeometry(0.03, 0.34, 3, 8), new MeshStandardMaterial({ color: '#ff5a1f', roughness: 0.6 })), 0.28, -3.1, 0.62);
  badge.scale.set(6, 1, 1);

  const scale = height / (1.15 - foot);
  body.scale.setScalar(scale);
  body.position.y = -foot * scale;
  const root = new Group();
  root.add(body);
  return root;
}
