/**
 * Small sculpting kit. Shapes are described as signed distance fields or as a radius per
 * direction, then wrapped with a grid. That gives smooth organic forms from a few numbers.
 */
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { atOnce, type Steps } from '../lib/steps';

export type Sdf = (x: number, y: number, z: number) => number;
export type Rgb = readonly [number, number, number];
export type Paint = (x: number, y: number, z: number, out: [number, number, number]) => void;

/** Math.hypot is many times slower, and this runs millions of times per face. */
const length = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);

export function ellipsoid(
  x: number, y: number, z: number,
  cx: number, cy: number, cz: number,
  rx: number, ry: number, rz: number,
): number {
  const px = x - cx, py = y - cy, pz = z - cz;
  const k0 = length(px / rx, py / ry, pz / rz);
  const k1 = length(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}

/** Capsule whose radius goes from ra to rb. */
export function capsule(
  x: number, y: number, z: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  ra: number, rb: number,
): number {
  const px = x - ax, py = y - ay, pz = z - az;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
  return length(px - dx * h, py - dy * h, pz - dz * h) - (ra + (rb - ra) * h);
}

/** Blended union. */
export function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Blended intersection; use with a negated shape to carve. */
export const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

/** Walks from outside towards the centre until it meets the surface. */
export function traceRadius(sdf: Sdf, dx: number, dy: number, dz: number, reach: number): number {
  let t = reach;
  for (let i = 0; i < 28; i++) {
    const d = sdf(dx * t, dy * t, dz * t);
    t -= d * 0.92;
    if (Math.abs(d) < 0.0015 || t < 0.05) break;
  }
  return Math.max(t, 0.05);
}

export interface RadialOptions {
  /** Columns around and rows from top to bottom. */
  cols: number;
  rows: number;
  /** Below 1 packs more columns towards the front (+z). */
  focus?: number;
  /** Portion of the sphere to cover, from the top. */
  from?: number;
  to?: number;
  /** Takes normals from the field instead of from the grid. */
  field?: Sdf;
  paint?: Paint;
}

/** Wraps a grid around the origin, asking for the radius in every direction. */
export function* radialSteps(
  radius: (dx: number, dy: number, dz: number) => number,
  { cols, rows, focus = 1, from = 0, to = 1, field, paint }: RadialOptions,
): Steps<BufferGeometry> {
  const stride = cols + 1;
  const count = stride * (rows + 1);
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const col = paint ? new Float32Array(count * 3) : null;

  for (let j = 0; j <= rows; j++) {
    yield;
    const theta = Math.PI * (from + (to - from) * (j / rows));
    const st = Math.sin(theta), ct = Math.cos(theta);
    for (let i = 0; i <= cols; i++) {
      const s = (i / cols) * 2 - 1;
      const phi = Math.PI * s * (focus + (1 - focus) * s * s);
      const dx = st * Math.sin(phi), dy = ct, dz = st * Math.cos(phi);
      const r = radius(dx, dy, dz);
      const o = j * stride + i;
      pos[o * 3] = dx * r;
      pos[o * 3 + 1] = dy * r;
      pos[o * 3 + 2] = dz * r;
      uv[o * 2] = i / cols;
      uv[o * 2 + 1] = 1 - j / rows;
    }
  }

  const a = new Vector3(), b = new Vector3(), n = new Vector3();
  const at = (i: number, j: number, out: Vector3): Vector3 => {
    // The first and last column are the same line, so wrap around the seam.
    const ci = ((i % cols) + cols) % cols;
    const o = (Math.max(0, Math.min(rows, j)) * stride + ci) * 3;
    return out.set(pos[o]!, pos[o + 1]!, pos[o + 2]!);
  };
  const c = new Vector3();
  const rgb: [number, number, number] = [1, 1, 1];
  for (let j = 0; j <= rows; j++) {
    yield;
    for (let i = 0; i <= cols; i++) {
      const o = (j * stride + i) * 3;
      const x = pos[o]!, y = pos[o + 1]!, z = pos[o + 2]!;
      if (field) {
        const e = 0.006;
        n.set(
          field(x + e, y, z) - field(x - e, y, z),
          field(x, y + e, z) - field(x, y - e, z),
          field(x, y, z + e) - field(x, y, z - e),
        );
      } else {
        at(i + 1, j, a).sub(at(i - 1, j, c));
        at(i, j + 1, b).sub(at(i, j - 1, c));
        n.crossVectors(b, a);
      }
      if (n.lengthSq() < 1e-12) n.set(x, y, z);
      n.normalize();
      nor[o] = n.x;
      nor[o + 1] = n.y;
      nor[o + 2] = n.z;
      if (paint && col) {
        rgb[0] = rgb[1] = rgb[2] = 1;
        paint(x, y, z, rgb);
        col.set(rgb, o);
      }
    }
  }

  const index: number[] = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const p = j * stride + i, q = p + stride;
      index.push(p, q, p + 1, q, q + 1, p + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setIndex(index);
  return g;
}

export const radialGeometry = (...args: Parameters<typeof radialSteps>): BufferGeometry => atOnce(radialSteps(...args));

export interface LoftPoint {
  p: Vector3;
  /** Direction pointing away from the surface underneath. */
  out: Vector3;
  /** Half height along the surface and half depth away from it. */
  h: number;
  d: number;
}

/** Sweeps an ellipse along a line. Used for lips, brows, moustaches and ponytails. */
export function loft(points: readonly LoftPoint[], sides = 10): BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  const tangent = new Vector3(), up = new Vector3(), v = new Vector3();
  points.forEach((pt, i) => {
    const prev = points[Math.max(0, i - 1)]!, next = points[Math.min(points.length - 1, i + 1)]!;
    tangent.subVectors(next.p, prev.p).normalize();
    up.crossVectors(pt.out, tangent).normalize();
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      v.copy(pt.p).addScaledVector(up, Math.cos(a) * pt.h).addScaledVector(pt.out, Math.sin(a) * pt.d);
      pos.push(v.x, v.y, v.z);
    }
  });
  for (let i = 0; i < points.length - 1; i++) {
    for (let s = 0; s < sides; s++) {
      const p = i * sides + s, q = i * sides + ((s + 1) % sides);
      index.push(p, q, p + sides, q, q + sides, p + sides);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
