/** Sculpted characters, generated per seed. The same seed always gives the same person. */
import {
  BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, Group, Material, Mesh, MeshPhysicalMaterial,
  MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { clamp, mix, pick, rng, smoothstep } from '../lib/math';
import { atOnce, type Steps } from '../lib/steps';
import {
  capsule, ellipsoid, loft, radialSteps, smax, smin, traceRadius, type LoftPoint, type Paint, type Sdf,
} from './sculpt';

/* skin, lip */
const SKIN = [
  ['#f2d2bb', '#c9766b'], ['#e8bd9d', '#bd6d60'], ['#d8a988', '#ad6353'], ['#bf906f', '#985a4c'],
  ['#9a7055', '#80493d'], ['#765341', '#673b33'], ['#523a2f', '#4a2b26'], ['#f5ddcd', '#d2857c'],
] as const;
const HAIR = ['#17110f', '#2a1a12', '#4a2c1a', '#7a4a26', '#b98545', '#dcbf87', '#26262b', '#8f3a1c', '#b9b4ae'] as const;
const HAIR_DARK = ['#17110f', '#2a1a12', '#26262b', '#3b2417', '#b9b4ae'] as const;
const DYED = ['#ff5a1f', '#c2477a', '#3a6ea8'] as const;
const IRIS = ['#4a2c18', '#5d3a1c', '#2f4a63', '#4b6b4a', '#6d6f45', '#33231a'] as const;
const CLOTH = ['#1c1c1f', '#ff5a1f', '#ece7e0', '#3e4147', '#8f887f', '#f6f3ee', '#24384f', '#6d5747', '#cdbb9d', '#42584a'] as const;
export const BACKDROPS = ['#f1e4d9', '#e7e4df', '#f7ddcd', '#dfe5ea', '#efdcd8', '#e9e2d2', '#dde4da'] as const;

export type HairStyle =
  | 'crop' | 'side' | 'long' | 'bun' | 'afro' | 'curls' | 'pony' | 'buzz' | 'bald' | 'bob';
const STYLES: readonly HairStyle[] = [
  'crop', 'side', 'long', 'bun', 'afro', 'curls', 'pony', 'buzz', 'bald', 'bob', 'crop', 'side', 'long', 'curls',
];
type Beard = 'none' | 'full' | 'goatee' | 'stubble' | 'moustache';
type Top = 'crew' | 'turtle' | 'hoodie' | 'collar';

interface Shape {
  width: number; jaw: number; chin: number; cheek: number; brow: number;
  noseLen: number; noseWide: number; noseTip: number;
  eyeX: number; eyeY: number; eyeR: number; mouthY: number; mouthW: number; lip: number; ear: number;
}

export interface Character {
  group: Group;
  /** Surface of the bare head, for overlays such as the scan mesh. */
  headGeometry: BufferGeometry;
  head: Sdf;
  shape: Shape;
  backdrop: string;
  yaw: number;
  skin: string;
  /** Shared with the body, so clothes match below the bust. */
  cloth: Material;
}

export interface CharacterOptions {
  /** A single matte material and no hair, for the scan bust. */
  clay?: boolean;
  /** 1 suits portraits; raise it for close-ups. */
  detail?: number;
}

function headField(s: Shape): Sdf {
  const ex = s.eyeX, ey = s.eyeY, my = s.mouthY;
  return (x0, y, z) => {
    const x = Math.abs(x0); // faces are symmetric, so half the work
    let d = ellipsoid(x, y, z, 0, 0.2, -0.1, 0.83 * s.width, 0.82, 0.92);
    d = smin(d, ellipsoid(x, y, z, 0, -0.34, 0.08, 0.7 * s.width * s.jaw, 0.6, 0.72), 0.3);
    d = smin(d, ellipsoid(x, y, z, 0.39 * s.jaw, -0.54, 0.1, 0.18, 0.18, 0.3), 0.24);
    d = smin(d, ellipsoid(x, y, z, 0, -0.83, 0.46, 0.24 * s.chin, 0.14, 0.18), 0.24);
    d = smin(d, ellipsoid(x, y, z, 0.4, -0.24, 0.5, 0.24, 0.22, 0.25 * s.cheek), 0.24);
    // eye sockets first, then the brow above them
    d = smax(d, -ellipsoid(x, y, z, ex, ey - 0.01, 0.96, 0.21, 0.15, 0.19), 0.16);
    d = smin(d, capsule(x, y, z, 0.12, ey + 0.21, 0.76, 0.46, ey + 0.2, 0.62, 0.07 * s.brow, 0.05), 0.16);
    // nose
    const ny = ey - 0.34 * s.noseLen;
    d = smin(d, capsule(x, y, z, 0, ey + 0.08, 0.77, 0, ny, 0.92 * s.noseTip, 0.05, 0.082 * s.noseWide), 0.1);
    d = smin(d, ellipsoid(x, y, z, 0, ny - 0.01, 0.93 * s.noseTip, 0.1 * s.noseWide, 0.085, 0.09), 0.05);
    d = smin(d, ellipsoid(x, y, z, 0.1 * s.noseWide, ny - 0.03, 0.84, 0.065 * s.noseWide, 0.06, 0.085), 0.05);
    // the soft mound the mouth sits on
    d = smin(d, ellipsoid(x, y, z, 0, my + 0.01, 0.66, 0.26, 0.17, 0.17), 0.16);
    return d;
  };
}

/** The head is symmetric, so half a table answers every lookup made by hair and beards. */
function* cachedRadius(head: Sdf): Steps<(dx: number, dy: number, dz: number) => number> {
  const A = 96, B = 96;
  const table = new Float32Array((A + 1) * (B + 1));
  for (let j = 0; j <= B; j++) {
    yield;
    const theta = (Math.PI * j) / B, st = Math.sin(theta), ct = Math.cos(theta);
    for (let i = 0; i <= A; i++) {
      const phi = (Math.PI * i) / A;
      table[j * (A + 1) + i] = traceRadius(head, st * Math.sin(phi), ct, st * Math.cos(phi), 1.35);
    }
  }
  return (dx, dy, dz) => {
    const u = (Math.atan2(Math.abs(dx), dz) / Math.PI) * A, v = (Math.acos(clamp(dy, -1, 1)) / Math.PI) * B;
    const i = Math.min(A - 1, Math.floor(u)), j = Math.min(B - 1, Math.floor(v));
    const fu = u - i, fv = v - j, o = j * (A + 1) + i;
    return mix(mix(table[o]!, table[o + 1]!, fu), mix(table[o + A + 1]!, table[o + A + 2]!, fu), fv);
  };
}

function hex(c: string): [number, number, number] {
  const k = new Color(c);
  return [k.r, k.g, k.b];
}

/** Two sets of strands at different widths, so hair does not look like corrugated card. */
const strand = (a: number, drift: number): number =>
  0.55 * Math.sin(a + drift) + 0.3 * Math.sin(a * 1.83 + 1.7 - drift * 1.6) + 0.25 * Math.sin(a * 0.41 + drift * 2.3);

/** Cheap wavy noise, enough to break up hair and beards. */
const wobble = (x: number, y: number, z: number): number =>
  Math.sin(x * 5.1 + Math.sin(z * 4.3) * 1.3) * Math.sin(y * 4.7 + Math.sin(x * 3.9) * 1.1) * Math.cos(z * 5.3 + y * 1.7);

export function* characterSteps(seed: number, { clay = false, detail = 1 }: CharacterOptions = {}): Steps<Character> {
  const r = rng(Math.imul(seed + 1, 0x9e3779b1));
  const one = (lo: number, hi: number): number => mix(lo, hi, r());
  const [skinHex, lipHex] = clay ? (['#d9cec3', '#cdbfb2'] as const) : pick(r, SKIN);
  const deep = SKIN.findIndex(([c]) => c === skinHex) >= 3;
  const naturalHex = pick(r, deep && r() < 0.8 ? HAIR_DARK : HAIR);
  const hairHex = r() < 0.07 ? pick(r, DYED) : naturalHex;
  const style: HairStyle = clay ? 'bald' : pick(r, STYLES);
  const shortHair = style === 'crop' || style === 'side' || style === 'buzz' || style === 'bald' || style === 'curls';
  const beard: Beard = clay || !shortHair || r() < 0.5 ? 'none' : pick(r, ['full', 'goatee', 'stubble', 'moustache', 'full'] as const);
  const glasses = !clay && r() < 0.24;
  const smile = clay ? 0.25 : one(0.15, 1);
  const grin = !clay && smile > 0.72;
  const clothHex = clay ? '#d9cec3' : pick(r, CLOTH);
  const top: Top = clay ? 'crew' : pick(r, ['crew', 'crew', 'turtle', 'hoodie', 'collar'] as const);

  const shape: Shape = clay
    ? { width: 0.97, jaw: 0.98, chin: 1, cheek: 1, brow: 1.05, noseLen: 1, noseWide: 0.95, noseTip: 1, eyeX: 0.3, eyeY: 0.03, eyeR: 0.145, mouthY: -0.5, mouthW: 0.2, lip: 1.15, ear: 1 }
    : {
        width: one(0.94, 1.05), jaw: one(0.88, 1.08), chin: one(0.8, 1.35), cheek: one(0.92, 1.12), brow: one(0.7, 1.25),
        noseLen: one(0.82, 1.14), noseWide: one(0.82, 1.3), noseTip: one(0.96, 1.05),
        eyeX: one(0.285, 0.325), eyeY: one(0, 0.05), eyeR: one(0.15, 0.172), mouthY: one(-0.52, -0.47),
        mouthW: one(0.17, 0.23), lip: one(0.75, 1.35), ear: one(0.88, 1.14),
      };

  const group = new Group();
  const head = headField(shape);
  const headRadius = yield* cachedRadius(head);
  const surface = new Vector3();
  /** Point on the front of the face at (x, y). */
  const faceZ = (x: number, y: number): number => {
    let z = 1.5;
    for (let i = 0; i < 28; i++) {
      const d = head(x, y, z);
      z -= d * 0.9;
      if (Math.abs(d) < 0.001) break;
    }
    return z;
  };
  const onFace = (x: number, y: number, lift = 0): { p: Vector3; out: Vector3 } => {
    const z = faceZ(x, y), e = 0.02;
    const out = new Vector3(
      head(x + e, y, z) - head(x - e, y, z), head(x, y + e, z) - head(x, y - e, z), head(x, y, z + e) - head(x, y, z - e),
    ).normalize();
    return { p: new Vector3(x, y, z).addScaledVector(out, lift), out };
  };

  const add = (geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh => {
    const m = new Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };

  /* ---------- materials ---------- */
  const skin = hex(skinHex), lip = hex(lipHex), hair = hex(hairHex), natural = hex(naturalHex);
  const skinMat = clay
    ? new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })
    : new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.56, sheen: 0.5, sheenRoughness: 0.45, sheenColor: new Color(lipHex) });
  const plainSkin = clay
    ? new MeshStandardMaterial({ color: skinHex, roughness: 0.82 })
    : new MeshPhysicalMaterial({ color: skinHex, roughness: 0.56, sheen: 0.4, sheenRoughness: 0.5, sheenColor: new Color(lipHex) });
  const hairMat = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, sheen: 0.6, sheenRoughness: 0.35, sheenColor: new Color(hairHex).lerp(new Color('#ffffff'), 0.35) });
  const browHex = new Color(naturalHex).lerp(new Color('#3a2418'), 0.35);
  const hairPlain = new MeshPhysicalMaterial({ color: hairHex, roughness: 0.65, sheen: 0.4, sheenRoughness: 0.4, sheenColor: new Color(hairHex).lerp(new Color('#ffffff'), 0.3) });
  const browMat = new MeshPhysicalMaterial({ color: browHex, roughness: 0.75, sheen: 0.3, sheenColor: browHex });
  const lipMat = new MeshPhysicalMaterial({ color: lipHex, roughness: clay ? 0.8 : 0.42, clearcoat: clay ? 0 : 0.15 });
  const clothMat = new MeshPhysicalMaterial({ color: clothHex, roughness: 0.94, sheen: clay ? 0 : 0.7, sheenRoughness: 0.6, sheenColor: new Color(clothHex).lerp(new Color('#ffffff'), 0.4) });
  const dark = new MeshStandardMaterial({ color: clay ? '#8f8276' : '#1a0f0c', roughness: 0.7 });

  /* ---------- hairline ---------- */
  // Height above which hair grows, from the nape, over the ear, to the forehead.
  const forehead = one(0.5, 0.62);
  const peak = r() < 0.3 ? 0.08 : 0;
  const hairline = (x: number, z: number): number => {
    const ax = Math.abs(x);
    return (
      -0.62 +
      0.74 * smoothstep(-0.46, -0.2, z) -
      0.24 * smoothstep(0.02, 0.14, z) * (1 - smoothstep(0.2, 0.34, z)) +
      (forehead - 0.12) * smoothstep(0.22, 0.6, z) -
      peak * smoothstep(0.2, 0, ax) * smoothstep(0.5, 0.7, z)
    );
  };

  /* ---------- head ---------- */
  const flush = one(0.05, 0.3);
  const beardShade = beard === 'stubble' ? 0.3 : beard === 'full' || beard === 'goatee' ? 0.22 : 0;
  const paintSkin: Paint = (x, y, z, out) => {
    const ax = Math.abs(x);
    const cheek = Math.exp(-((ax - 0.4) ** 2 / 0.03 + (y + 0.24) ** 2 / 0.025)) * smoothstep(0.2, 0.6, z);
    const nose = Math.exp(-(ax ** 2 / 0.012 + (y - shape.eyeY + 0.34 * shape.noseLen) ** 2 / 0.012)) * smoothstep(0.7, 0.9, z);
    const socket = Math.exp(-((ax - shape.eyeX) ** 2 / 0.022 + (y - shape.eyeY) ** 2 / 0.014)) * smoothstep(0.4, 0.7, z);
    const under = smoothstep(-0.55, -0.95, y) * smoothstep(0.55, 0.1, z);
    const red = clay ? 0 : clamp((cheek * 1.1 + nose * 0.7) * flush);
    const shade = 1 - socket * 0.16 - under * 0.3;
    let grown = 0;
    if (beardShade > 0) {
      const line = smoothstep(-0.12, -0.34, y + ax * 0.12) * smoothstep(-0.1, 0.12, z);
      const lips = Math.exp(-((x / 0.26) ** 4 + ((y - shape.mouthY) / 0.1) ** 4));
      grown = beardShade * line * (1 - lips);
    }
    if (style === 'buzz' || style === 'bald') {
      if (!clay) grown = Math.max(grown, (style === 'buzz' ? 0.72 : 0.08) * smoothstep(-0.03, 0.05, y - hairline(x, z)));
    }
    for (let i = 0; i < 3; i++) {
      out[i] = mix(mix(skin[i]!, lip[i]!, red), natural[i]!, grown) * shade;
    }
  };
  const headGeometry = yield* radialSteps((dx, dy, dz) => traceRadius(head, dx, dy, dz, 1.35), {
    cols: Math.round(104 * detail), rows: Math.round(84 * detail), focus: 0.5, field: head, paint: paintSkin,
  });
  add(headGeometry, skinMat);

  /* ---------- ears ---------- */
  const ear: Sdf = (x, y, z) => {
    let d = ellipsoid(x, y, z, 0, 0, 0, 0.065, 0.2, 0.13);
    d = smin(d, ellipsoid(x, y, z, 0, -0.15, 0.03, 0.05, 0.075, 0.065), 0.06);
    d = smax(d, -ellipsoid(x, y, z, 0.075, 0.025, 0.02, 0.05, 0.12, 0.075), 0.05);
    return d;
  };
  const earGeo = yield* radialSteps((x, y, z) => traceRadius(ear, x, y, z, 0.32), { cols: 40, rows: 28, field: ear });
  for (const side of [-1, 1]) {
    const e = add(earGeo, plainSkin, side * 0.83 * shape.width, -0.04, -0.06);
    e.scale.setScalar(shape.ear);
    e.rotation.set(-0.12, side > 0 ? -0.42 : Math.PI + 0.42, 0);
    if (side < 0) e.rotation.x = 0.12;
  }

  /* ---------- eyes ---------- */
  const R = shape.eyeR;
  const white = new MeshPhysicalMaterial({ color: clay ? '#e3dad0' : '#f7f3ee', roughness: clay ? 0.8 : 0.22, clearcoat: clay ? 0 : 1, clearcoatRoughness: 0.05 });
  const irisMat = new MeshPhysicalMaterial({ color: clay ? '#b7a99b' : pick(r, IRIS), roughness: 0.3, clearcoat: clay ? 0 : 1, clearcoatRoughness: 0.03 });
  const ringMat = new MeshStandardMaterial({ color: clay ? '#a39587' : '#1c120d', roughness: 0.4 });
  const pupilMat = new MeshPhysicalMaterial({ color: clay ? '#8f8276' : '#070505', roughness: 0.15, clearcoat: clay ? 0 : 1 });
  const glint = new MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.2 });
  const cap = (radius: number, angle: number): SphereGeometry => new SphereGeometry(radius, 28, 10, 0, Math.PI * 2, 0, angle);
  const lidOpen = clay ? 0.44 : one(0.34, 0.6);
  const gazeX = clay ? 0 : one(-0.1, 0.1);
  for (const side of [-1, 1]) {
    const eye = new Group();
    const x = side * shape.eyeX;
    eye.position.set(x, shape.eyeY, faceZ(x, shape.eyeY) - R * 0.5);
    const part = (g: BufferGeometry, m: Material, rx = 0): Mesh => {
      const k = new Mesh(g, m);
      k.rotation.x = rx;
      k.receiveShadow = true;
      eye.add(k);
      return k;
    };
    part(new SphereGeometry(R, 28, 20), white);
    // iris and pupil are thin caps that face forward and share one gaze
    const look = new Group();
    look.rotation.set(Math.PI / 2 - 0.02, 0, 0);
    const gaze = new Group();
    gaze.rotation.y = gazeX - side * 0.05;
    gaze.add(look);
    eye.add(gaze);
    for (const [radius, angle, mat] of [[1.004, 0.66, ringMat], [1.01, 0.59, irisMat], [1.018, 0.31, pupilMat]] as const) {
      look.add(new Mesh(cap(R * radius, angle), mat));
    }
    if (!clay) {
      const g = new Mesh(new SphereGeometry(R * 0.13, 10, 8), glint);
      g.position.set(R * -0.3, R * 0.36, R * 0.93);
      eye.add(g);
    }
    // eyelids: skin-coloured caps from above and below, with a lash line on the upper edge
    const upper = 1.5 - lidOpen * 0.75;
    const lidUp = part(cap(R * 1.1, upper), plainSkin, -0.18);
    lidUp.rotation.z = side * -0.08;
    lidUp.castShadow = true;
    const lidLow = part(cap(R * 1.08, 0.95), plainSkin, Math.PI + 0.12);
    lidLow.rotation.z = side * 0.05;
    const lash = new Mesh(new TorusGeometry(R * 1.1 * Math.sin(upper), R * (clay ? 0.03 : 0.062), 6, 40), clay ? plainSkin : dark);
    lash.rotation.x = Math.PI / 2;
    lash.position.y = R * 1.1 * Math.cos(upper);
    lidUp.add(lash);
    group.add(eye);

    /* brow */
    if (!clay) {
      const arch = one(0.02, 0.06), thick = one(0.026, 0.046);
      const pts: LoftPoint[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const bx = side * mix(shape.eyeX - 0.17, shape.eyeX + 0.21, t);
        const by = shape.eyeY + 0.235 + Math.sin(t * Math.PI * 0.8) * arch - t * t * 0.05;
        const { p, out } = onFace(bx, by, 0.006);
        const taper = Math.sin(Math.PI * clamp(0.12 + t * 0.86)) ** 0.6;
        pts.push({ p, out, h: thick * taper + 0.002, d: 0.024 * taper + 0.002 });
      }
      add(loft(pts), browMat);
    }
  }

  /* ---------- mouth ---------- */
  const line = (w: number, dy: (u: number) => number, h: (u: number) => number, d: number, lift: number): LoftPoint[] =>
    Array.from({ length: 21 }, (_, i) => {
      const u = i / 10 - 1;
      const x = u * w;
      const y = shape.mouthY + u * u * 0.075 * smile + dy(u);
      const { p, out } = onFace(x, y, lift);
      return { p, out, h: Math.max(h(u), 0.002), d: d * Math.max(0.15, 1 - u ** 4) };
    });
  const round = (u: number): number => Math.sqrt(Math.max(0, 1 - u * u));
  const w = shape.mouthW * mix(0.95, 1.2, smile);
  const gap = grin ? 0.045 : 0;
  const bow = (u: number): number => Math.exp(-((Math.abs(u) - 0.24) ** 2) / 0.03) * 0.012;
  add(loft(line(w, (u) => 0.026 * shape.lip * round(u) + gap * 0.5 * round(u) + bow(u) * 0.5, (u) => (0.026 * shape.lip + bow(u)) * round(u) ** 0.8, 0.034, 0.002), 12), lipMat);
  add(loft(line(w * 0.94, (u) => (-0.034 * shape.lip - gap) * round(u), (u) => 0.037 * shape.lip * round(u) ** 0.8, 0.042, 0.002), 12), lipMat);
  if (grin) {
    add(loft(line(w * 0.95, (u) => -gap * 0.3 * round(u), (u) => 0.042 * round(u), 0.016, 0.006), 10), dark);
    const teeth = new MeshPhysicalMaterial({ color: '#fbf7f0', roughness: 0.25, clearcoat: 0.6 });
    add(loft(line(w * 0.84, (u) => -gap * 0.1 * round(u), (u) => 0.024 * round(u), 0.012, 0.016), 10), teeth);
  } else {
    add(loft(line(w * 1.06, () => -0.003, () => 0.007, 0.012, 0.026), 8), clay ? new MeshStandardMaterial({ color: '#a89a8c', roughness: 0.9 }) : dark);
  }

  /* ---------- hair ---------- */
  const paintHair = (groove: (x: number, y: number, z: number) => number): Paint => (x, y, z, out) => {
    const v = 1 + groove(x, y, z) * 0.28 + wobble(x * 1.6, y * 1.6, z * 1.6) * 0.1;
    for (let i = 0; i < 3; i++) out[i] = clamp(hair[i]! * v, 0, 1);
  };
  const side = r() < 0.5 ? -1 : 1;
  if (style !== 'bald' && style !== 'buzz') {
    let groove: (x: number, y: number, z: number) => number;
    let thick: (x: number, y: number, z: number) => number;
    let line2 = hairline;
    let reach: Sdf | null = null;
    const az = (x: number, z: number): number => Math.atan2(x, z + 0.05);

    switch (style) {
      case 'crop': {
        const quiff = one(0.04, 0.2);
        groove = (x, y, z) => strand(x * 34 + z * 3, Math.sin(z * 5 + x * 2) * 1.6 + y * 2);
        thick = (x, y, z) => 0.075 + 0.07 * smoothstep(0.2, 0.9, y) + quiff * smoothstep(0.1, 0.75, z) * smoothstep(0.35, 0.75, y) + groove(x, y, z) * 0.017;
        line2 = (x, z) => hairline(x, z) + Math.sin(x * 24) * 0.022 * smoothstep(0.4, 0.6, z);
        break;
      }
      case 'side': {
        const px = side * 0.34;
        groove = (x, y, z) => strand(z * 27 + x * side * 9, Math.sin(y * 4 + z * 3) * 1.4);
        thick = (x, y, z) => {
          const away = clamp((px - x) * side * 1.2);
          const part = Math.exp(-(((x - px) / 0.035) ** 2)) * smoothstep(0.45, 0.7, y) * smoothstep(-0.3, 0.1, z);
          return 0.085 + 0.12 * smoothstep(0, 0.35, away) * smoothstep(0.3, 0.75, y) * smoothstep(-0.5, 0.5, z) - part * 0.07 + groove(x, y, z) * 0.014;
        };
        break;
      }
      case 'afro': {
        groove = (x, y, z) => Math.sin(x * 23 + Math.sin(y * 15) * 1.6) * Math.sin(y * 23 + Math.sin(z * 15) * 1.6) * Math.sin(z * 23 + Math.sin(x * 13));
        const big = one(0.32, 0.52);
        thick = (x, y, z) => big * smoothstep(-0.7, 0.35, y - z * 0.12) + 0.06 + groove(x, y, z) * 0.045 + wobble(x * 1.5, y * 1.5, z * 1.5) * 0.03;
        break;
      }
      case 'curls': {
        groove = (x, y, z) => Math.sin(x * 11 + Math.sin(y * 9) * 1.5) * Math.sin(y * 11 + Math.sin(z * 9) * 1.5) * Math.sin(z * 11 + 0.7);
        thick = (x, y, z) => 0.13 + 0.12 * smoothstep(0.2, 0.9, y) + groove(x, y, z) * 0.075;
        line2 = (x, z) => hairline(x, z) - 0.07 * smoothstep(0.4, 0.6, z) + Math.sin(x * 15) * 0.035;
        break;
      }
      case 'bun':
      case 'pony':
        groove = (x, y, z) => strand(Math.atan2(x, y - 0.1) * 36, Math.sin(z * 4) * 0.8);
        thick = (x, y, z) => 0.055 + 0.02 * smoothstep(0.3, 0.9, y) + groove(x, y, z) * 0.009;
        break;
      case 'long':
      case 'bob': {
        const bangs = style === 'bob' || r() < 0.3;
        const floor = style === 'bob' ? -0.72 : -1.42;
        const spread = style === 'bob' ? 1.0 : 0.94;
        groove = (x, y, z) => strand(az(x, z) * 34, Math.sin(y * 3.2 + az(x, z) * 2) * 1.3);
        thick = (x, y, z) => 0.1 + 0.05 * smoothstep(0.3, 0.9, y) + groove(x, y, z) * 0.012;
        reach = (x, y, z) => {
          let d = ellipsoid(x, y, z, 0, 0.2, -0.12, 0.94, 0.95, 1.0);
          d = smin(d, ellipsoid(x, y, z, 0, floor * 0.42, -0.26, spread, Math.abs(floor) * 0.82, 0.76), 0.3);
          return smax(d, floor - y, 0.2);
        };
        // open at the front: a curtain at the temples instead of a line over the ear
        const front = bangs ? 0.3 : forehead - 0.02;
        line2 = (x, z) =>
          -3.2 + (3.2 + front) * smoothstep(0.16, 0.5, z) +
          (bangs ? Math.sin(x * 20) * 0.018 : 0.16 * smoothstep(0.5, 0, Math.abs(x - side * 0.12)) - 0.08);
        break;
      }
    }

    const strands = groove, bulk = thick, edge = line2, outer = reach;
    const hairGeo = yield* radialSteps(
      (dx, dy, dz) => {
        const rh = headRadius(dx, dy, dz);
        surface.set(dx * rh, dy * rh, dz * rh);
        const { x, y, z } = surface;
        const chin = outer ? smoothstep(0.66, 0.52, Math.abs(x)) * smoothstep(-0.3, -0.5, y) * smoothstep(-0.5, -0.25, z) : 0;
        const m = smoothstep(-0.05, 0.055, y - edge(x, z)) * (1 - chin);
        const full = outer ? Math.max(rh + 0.05, traceRadius(outer, dx, dy, dz, 2.1) + strands(x, y, z) * 0.013) : rh + bulk(x, y, z);
        // Rounds the edge, then tucks it under the skin so the hairline stays crisp.
        return m <= 0 ? rh - 0.09 : mix(rh - 0.05, full, Math.sqrt(m));
      },
      { cols: Math.round(230 * detail), rows: Math.round(116 * detail), focus: 0.75, paint: paintHair(strands) },
    );
    add(hairGeo, hairMat);

    if (style === 'bun') {
      const bun = yield* radialSteps((x, y, z) => 0.3 + Math.sin(Math.atan2(x, z) * 3 + y * 9) * 0.016, { cols: 48, rows: 32, paint: paintHair((x, y, z) => Math.sin(Math.atan2(x, z) * 3 + y * 30)) });
      const high = r() < 0.6;
      add(bun, hairMat, 0, high ? 1.16 : 0.62, high ? -0.34 : -1.08);
    }
    if (style === 'pony') {
      const pts: LoftPoint[] = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        pts.push({
          p: new Vector3(side * 0.34 * t, 0.62 - t * 1.5, -1.02 - Math.sin(t * Math.PI) * 0.28),
          out: new Vector3(1, 0, 0),
          h: 0.2 * Math.sin(Math.PI * clamp(0.16 + t * 0.8)) ** 0.7,
          d: 0.2 * Math.sin(Math.PI * clamp(0.16 + t * 0.8)) ** 0.7,
        });
      }
      add(loft(pts, 14), hairPlain);
      const band = add(new TorusGeometry(0.12, 0.04, 8, 20), new MeshStandardMaterial({ color: '#ff5a1f', roughness: 0.7 }), 0, 0.62, -1);
      band.rotation.x = 0.5;
    }
  }

  /* ---------- facial hair ---------- */
  if (beard === 'full' || beard === 'goatee') {
    const strands = (x: number, y: number, z: number): number => Math.sin(Math.atan2(x, z) * 34 + Math.sin(y * 9));
    const geo = yield* radialSteps(
      (dx, dy, dz) => {
        const rh = headRadius(dx, dy, dz);
        const x = dx * rh, y = dy * rh, z = dz * rh, ax = Math.abs(x);
        const lips = 1 - smoothstep(0.75, 1.15, Math.hypot(x / (w * 1.12), (y - shape.mouthY + 0.004) / 0.105));
        const jaw = beard === 'full'
          ? smoothstep(-0.2, -0.32, y + ax * 0.05 - 0.22 * smoothstep(0.5, 0.75, ax)) * smoothstep(-0.02, 0.12, z)
          : smoothstep(0.25, 0.17, ax + 0.16 * smoothstep(-0.62, -0.95, y)) * smoothstep(-0.33, -0.39, y) * smoothstep(0.38, 0.56, z);
        const philtrum = smoothstep(shape.eyeY - 0.34 * shape.noseLen - 0.05, shape.eyeY - 0.34 * shape.noseLen - 0.1, y);
        const m = jaw * (1 - lips) * mix(1, philtrum, smoothstep(0.3, 0.1, ax));
        return mix(rh - 0.04, rh + (beard === 'full' ? 0.05 + 0.05 * smoothstep(-0.5, -0.9, y) : 0.035) + strands(x, y, z) * 0.006, Math.sqrt(m));
      },
      { cols: 130, rows: 100, focus: 0.45, from: 0.42, paint: paintHair(strands) },
    );
    add(geo, hairMat);
  }
  if (beard === 'moustache') {
    const base = shape.mouthY + 0.1;
    const pts = Array.from({ length: 21 }, (_, i): LoftPoint => {
      const u = i / 10 - 1;
      const { p, out } = onFace(u * 0.27, base - u * u * 0.06 - Math.exp(-u * u * 30) * -0.006, 0.012);
      return { p, out, h: 0.045 * Math.sqrt(Math.max(0, 1 - u * u)) + 0.004, d: 0.042 * (1 - u ** 4) + 0.004 };
    });
    add(loft(pts, 12), browMat);
  }

  /* ---------- glasses ---------- */
  if (glasses) {
    const frame = new MeshPhysicalMaterial({ color: pick(r, ['#141414', '#5a3420', '#b98a3e', '#2a2f3a'] as const), roughness: 0.25, metalness: 0.2, clearcoat: 1 });
    const lens = new MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, roughness: 0.02, clearcoat: 1 });
    const roundness = r() < 0.5 ? 1 : 0.84;
    const z = faceZ(0, shape.eyeY) + 0.05;
    for (const s of [-1, 1]) {
      const rim = add(new TorusGeometry(0.225, 0.017, 10, 44), frame, s * (shape.eyeX + 0.005), shape.eyeY, z - 0.02);
      rim.scale.set(1.04, roundness, 1);
      rim.rotation.y = s * 0.14;
      const glass = add(new SphereGeometry(0.222, 24, 8, 0, Math.PI * 2, 0, 0.5), lens, 0, 0, -0.18);
      glass.scale.set(2.05, 1, 2.05);
      glass.rotation.x = Math.PI / 2;
      glass.castShadow = glass.receiveShadow = false;
      rim.add(glass);
      const hinge = new Vector3(s * (shape.eyeX + 0.235), shape.eyeY + 0.04, z - 0.05);
      const tip = new Vector3(s * 0.86 * shape.width, shape.eyeY + 0.05, -0.04);
      const arm = add(new CapsuleGeometry(0.014, hinge.distanceTo(tip), 4, 8), frame);
      arm.position.copy(hinge).lerp(tip, 0.5);
      arm.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), tip.clone().sub(hinge).normalize());
    }
    const bridge = add(new TorusGeometry(0.075, 0.015, 8, 16, Math.PI), frame, 0, shape.eyeY, z - 0.005);
    bridge.scale.y = 0.6;
  }

  /* ---------- neck, shoulders and clothes ---------- */
  const neckR = one(0.31, 0.38);
  const neckGeo = new CylinderGeometry(neckR, neckR * 1.16, 1.1, 40, 8, true);
  neckGeo.rotateX(0.1);
  add(neckGeo, plainSkin, 0, -1.15, -0.14);
  const torso: Sdf = (x, y, z) => {
    let d = ellipsoid(x, y, z, 0, -0.35, 0, 1.12, 0.92, 0.6);
    d = smin(d, capsule(Math.abs(x), y, z, 0, 0.24, -0.05, 1.02, 0.02, -0.06, 0.3, 0.3), 0.34);
    d = smin(d, capsule(Math.abs(x), y, z, 1.06, 0, -0.06, 1.28, -1.1, 0.02, 0.29, 0.24), 0.16);
    return d;
  };
  const folds = (x: number, y: number): number => Math.sin(x * 6 + y * 9) * Math.exp(-((Math.abs(x) - 0.85) ** 2) * 12) * 0.012;
  add(yield* radialSteps((x, y, z) => traceRadius(torso, x, y, z, 2.2) + folds(x, y), { cols: 96, rows: 56, focus: 0.7 }), clothMat, 0, -1.92, -0.1);
  // chest that shows inside the collar
  if (top !== 'turtle') {
    const chest = add(new SphereGeometry(0.5, 32, 16), plainSkin, 0, -1.72, -0.06);
    chest.scale.set(1.02, 0.34, 0.86);
  }
  const ring = (radius: number, tube: number, y: number, z: number, tilt: number, mat: Material = clothMat): Mesh => {
    const t = add(new TorusGeometry(radius, tube, 14, 48), mat, 0, y, z);
    t.rotation.x = Math.PI / 2 + tilt;
    return t;
  };
  if (top === 'crew') ring(0.485, 0.052, -1.555, -0.08, 0.2);
  if (top === 'turtle') {
    for (let i = 0; i < 4; i++) ring(neckR * 1.18 + 0.05 + i * 0.012, 0.085, -1.18 - i * 0.12, -0.12 + i * 0.01, 0.1);
  }
  if (top === 'hoodie') {
    ring(0.52, 0.13, -1.5, -0.14, 0.24).scale.set(1.08, 1.1, 1);
    const hood = add(new SphereGeometry(0.62, 32, 20), clothMat, 0, -1.34, -0.52);
    hood.scale.set(1.12, 0.6, 0.62);
    const cord = new MeshStandardMaterial({ color: '#f4efe8', roughness: 0.9 });
    for (const s of [-1, 1]) add(new CapsuleGeometry(0.022, 0.42, 4, 8), cord, s * 0.2, -1.86, 0.5).rotation.set(-0.12, 0, s * 0.05);
  }
  if (top === 'collar') {
    const flap = (s: number): LoftPoint[] =>
      Array.from({ length: 15 }, (_, i): LoftPoint => {
        const t = i / 14;
        const a = mix(Math.PI, 0.16, t);
        const rad = 0.46 + 0.03 * t;
        return {
          p: new Vector3(s * Math.sin(a) * rad, -1.4 - t * t * 0.3, Math.cos(a) * rad * 0.94 - 0.1 + t * t * 0.12),
          out: new Vector3(s * Math.sin(a), 0.55, Math.cos(a)).normalize(),
          h: 0.12 + 0.05 * t * t, d: 0.024,
        };
      });
    const shirt = new MeshPhysicalMaterial({ color: new Color(clothHex).lerp(new Color('#ffffff'), 0.14), roughness: 0.9, sheen: 0.5 });
    add(loft(flap(1), 12), shirt);
    add(loft(flap(-1), 12), shirt);
  }

  return { group, headGeometry, head, shape, backdrop: clay ? '#f6f3ef' : pick(r, BACKDROPS), yaw: one(-0.42, 0.42), skin: skinHex, cloth: clothMat };
}

export const buildCharacter = (seed: number, options?: CharacterOptions): Character => atOnce(characterSteps(seed, options));

export function disposeTree(root: { traverse(cb: (o: unknown) => void): void }): void {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    (o.geometry as BufferGeometry).dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) (m as Material).dispose();
  });
}
