/** Building blocks for the machine rooms: merged parts, instancing, shared materials. */
import {
  BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, Euler, Float32BufferAttribute, Group,
  InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion,
  SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, type ColorRepresentation, type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Identity } from '../lib/identity';
import type { Theme } from '../lib/theme';

export type Surface = 'metal' | 'paint' | 'rubber' | 'glow';
type V3 = readonly [number, number, number];

export interface Info {
  title: string;
  detail: string;
  note: string;
  hot?: boolean;
  /** People get an ID card: a portrait and a few labelled lines. */
  portrait?: { seed: number; photo?: string };
  rows?: readonly (readonly [label: string, value: string])[];
}

/** Something that can be hovered, clicked and described. */
export interface Pickable {
  mesh: InstancedMesh;
  info: (instance: number) => Info;
  /** Camera distance when it is focused. */
  distance: number;
  /** Camera direction when it is focused. */
  angle?: (instance: number) => number;
  /** Put the label next to it instead of on top. */
  beside?: boolean;
}

export interface Zone {
  group: Group;
  picks: Pickable[];
  view: { target: V3; radius: number; theta: number; phi: number };
  update(now: number, dt: number): void;
  setTheme(theme: Theme): void;
  /** Where the visitor stands, in the one room that has them. */
  visitor?: { pick: Pickable; index: number; set(who: Identity): void };
}

const MATERIALS: Record<Surface, () => Material> = {
  metal: () => new MeshStandardMaterial({ vertexColors: true, metalness: 0.65, roughness: 0.42 }),
  paint: () => new MeshStandardMaterial({ vertexColors: true, metalness: 0.08, roughness: 0.5 }),
  rubber: () => new MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.85 }),
  glow: () => new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
};
const shared = new Map<Surface, Material>();
export function material(surface: Surface): Material {
  let m = shared.get(surface);
  if (!m) shared.set(surface, (m = MATERIALS[surface]()));
  return m;
}

const tint = new Color();
function colored(source: BufferGeometry, color: ColorRepresentation, gain = 1): BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source;
  g.deleteAttribute('uv');
  tint.set(color).multiplyScalar(gain);
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set([tint.r, tint.g, tint.b], i * 3);
  g.setAttribute('color', new Float32BufferAttribute(c, 3));
  return g;
}

interface Place { rot?: V3; bevel?: number; gain?: number }

/** Collects simple shapes and merges them into one geometry per surface type. */
export class Parts {
  readonly #lists: Record<Surface, BufferGeometry[]> = { metal: [], paint: [], rubber: [], glow: [] };

  add(surface: Surface, g: BufferGeometry, color: ColorRepresentation, at: V3 = [0, 0, 0], { rot, gain }: Place = {}): this {
    const c = colored(g, color, gain);
    if (rot) c.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...rot)));
    c.translate(...at);
    this.#lists[surface].push(c);
    return this;
  }

  box(surface: Surface, size: V3, at: V3, color: ColorRepresentation, place: Place = {}): this {
    const g = place.bevel ? new RoundedBoxGeometry(...size, 2, place.bevel) : new BoxGeometry(...size);
    return this.add(surface, g, color, at, place);
  }

  /** Cylinder along an axis. */
  rod(surface: Surface, radius: number, length: number, at: V3, color: ColorRepresentation, axis: 'x' | 'y' | 'z' = 'y', sides = 14, gain = 1): this {
    const rot: V3 = axis === 'x' ? [0, 0, Math.PI / 2] : axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0];
    return this.add(surface, new CylinderGeometry(radius, radius, length, sides), color, at, { rot, gain });
  }

  ring(surface: Surface, radius: number, tube: number, at: V3, color: ColorRepresentation, place: Place & { sides?: number } = {}): this {
    return this.add(surface, new TorusGeometry(radius, tube, 5, place.sides ?? 20), color, at, place);
  }

  cable(surface: Surface, points: readonly V3[], radius: number, color: ColorRepresentation, segments = 14, sides = 6): this {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    return this.add(surface, new TubeGeometry(curve, segments, radius, sides), color);
  }

  /** Copies everything from another set, moved. Handy for assembling a rack from modules. */
  include(other: Parts, at: V3): this {
    for (const s of Object.keys(this.#lists) as Surface[]) {
      for (const g of other.#lists[s]) this.#lists[s].push(g.clone().translate(...at));
    }
    return this;
  }

  build(): { surface: Surface; geometry: BufferGeometry }[] {
    return (Object.keys(this.#lists) as Surface[]).flatMap((surface) => {
      const list = this.#lists[surface];
      if (!list.length) return [];
      const geometry = mergeGeometries(list);
      for (const g of list) g.dispose();
      return geometry ? [{ surface, geometry }] : [];
    });
  }

  /** One object. */
  mesh(shadow = true): Group {
    const group = new Group();
    for (const { surface, geometry } of this.build()) {
      const m = new Mesh(geometry, material(surface));
      m.castShadow = shadow && surface !== 'glow';
      m.receiveShadow = surface !== 'glow';
      group.add(m);
    }
    return group;
  }

  /** Many copies, one draw call per surface. */
  instances(matrices: readonly Matrix4[], shadow = false): Group {
    const group = new Group();
    for (const { surface, geometry } of this.build()) group.add(instanced(geometry, material(surface), matrices, shadow && surface !== 'glow'));
    return group;
  }
}

export function instanced(geometry: BufferGeometry, mat: Material, matrices: readonly Matrix4[], shadow = false): InstancedMesh {
  const m = new InstancedMesh(geometry, mat, matrices.length);
  matrices.forEach((x, i) => m.setMatrixAt(i, x));
  m.instanceMatrix.needsUpdate = true;
  m.castShadow = shadow;
  m.receiveShadow = !(mat instanceof MeshBasicMaterial);
  m.computeBoundingSphere();
  return m;
}

const helper = new Object3D();
export function place(x: number, y: number, z: number, ry = 0, scale = 1, rx = 0): Matrix4 {
  helper.position.set(x, y, z);
  helper.rotation.set(rx, ry, 0);
  helper.scale.setScalar(scale);
  helper.updateMatrix();
  return helper.matrix.clone();
}

/** Invisible boxes used for hover and click, so detailed meshes are never ray-tested. */
export function hitBoxes(size: V3, centers: readonly Matrix4[]): InstancedMesh {
  const m = instanced(new BoxGeometry(...size), new MeshBasicMaterial({ visible: false }), centers);
  m.receiveShadow = false;
  m.userData.size = size;
  return m;
}

export function instanceBox(mesh: InstancedMesh, i: number): { position: Vector3; quaternion: Quaternion; size: Vector3 } {
  const m = new Matrix4();
  mesh.updateWorldMatrix(true, false);
  mesh.getMatrixAt(i, m);
  m.premultiply(mesh.matrixWorld);
  const position = new Vector3(), quaternion = new Quaternion(), scale = new Vector3();
  m.decompose(position, quaternion, scale);
  const [w, h, d] = mesh.userData.size as V3;
  return { position, quaternion, size: new Vector3(w, h, d).multiply(scale) };
}

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  if (!x) throw new Error('2D canvas is not available');
  return [c, x];
}

export function texture(c: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

let contactMap: Texture | null = null;
/** Soft dark patch under an object, which seats it on the floor. */
export function contact(width: number, depth: number, x: number, z: number, strength = 0.55): Mesh {
  if (!contactMap) {
    const [c, g] = canvas(128, 128);
    g.shadowColor = '#000';
    g.shadowBlur = 26;
    g.shadowOffsetX = 256;
    g.fillStyle = '#000';
    for (let i = 0; i < 2; i++) g.fillRect(-256 + 30, 30, 68, 68);
    contactMap = new CanvasTexture(c);
  }
  const m = new Mesh(
    new PlaneGeometry(width * 1.75, depth * 1.75),
    new MeshBasicMaterial({ map: contactMap, transparent: true, opacity: strength, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.012, z);
  m.renderOrder = 1;
  return m;
}
