/** Cutaway room: a raised-floor slab with two walls, shared by all three zones. */
import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Theme } from '../lib/theme';
import { canvas, Parts, texture } from './kit';

export interface Room { group: Group; width: number; depth: number; height: number; setTheme(t: Theme): void }

function floorTexture(perforatedRows: readonly number[], tilesX: number, tilesZ: number): HTMLCanvasElement {
  const px = 64;
  const [c, g] = canvas(tilesX * px, tilesZ * px);
  for (let j = 0; j < tilesZ; j++) {
    for (let i = 0; i < tilesX; i++) {
      const v = 226 + ((i * 7 + j * 13) % 5) * 2;
      g.fillStyle = `rgb(${v},${v - 1},${v - 3})`;
      g.fillRect(i * px, j * px, px, px);
      if (perforatedRows.includes(j)) {
        g.fillStyle = '#8f8d8a';
        for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) { g.beginPath(); g.arc(i * px + 11 + a * 7, j * px + 11 + b * 7, 2, 0, 7); g.fill(); }
      }
      g.strokeStyle = '#b9b6b2';
      g.lineWidth = 1.5;
      g.strokeRect(i * px + 0.5, j * px + 0.5, px, px);
    }
  }
  return c;
}

export function buildRoom({ width = 15, depth = 12, height = 4.3, perforated = [] as readonly number[] } = {}): Room {
  const group = new Group();
  const tile = texture(floorTexture(perforated, Math.round(width / 0.75), Math.round(depth / 0.75)));
  tile.wrapS = tile.wrapT = RepeatWrapping;
  const floorMat = new MeshStandardMaterial({ map: tile, roughness: 0.5, metalness: 0.04 });
  const floor = new Mesh(new PlaneGeometry(width, depth), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;

  const slabMat = new MeshStandardMaterial({ roughness: 0.7 });
  const slab = new Mesh(new RoundedBoxGeometry(width + 0.36, 0.5, depth + 0.36, 3, 0.09), slabMat);
  slab.position.y = -0.262;
  slab.receiveShadow = true;

  const wallMat = new MeshStandardMaterial({ roughness: 0.88 });
  const wallT = 0.18;
  const back = new Mesh(new BoxGeometry(width + wallT, height, wallT), wallMat);
  back.position.set(-wallT / 2, height / 2, -depth / 2 - wallT / 2);
  const left = new Mesh(new BoxGeometry(wallT, height, depth), wallMat);
  left.position.set(-width / 2 - wallT / 2, height / 2, 0);
  for (const w of [back, left]) w.receiveShadow = true;
  group.add(floor, slab, back, left);

  // skirting, panel joints and a coloured cap on the cut edge
  const trim = new Parts();
  trim.box('paint', [width + 0.2, 0.07, wallT + 0.02], [-0.09, height + 0.03, -depth / 2 - wallT / 2], '#ff5a1f');
  trim.box('paint', [wallT + 0.02, 0.07, depth], [-width / 2 - wallT / 2, height + 0.03, 0], '#ff5a1f');
  trim.box('metal', [width, 0.12, 0.03], [0, 0.06, -depth / 2 + 0.015], '#8d939c');
  trim.box('metal', [0.03, 0.12, depth], [-width / 2 + 0.015, 0.06, 0], '#8d939c');
  group.add(trim.mesh(false));

  const wall = { light: new Color('#e6e5e3'), dark: new Color('#5a5c64') };
  const slabC = { light: new Color('#cbc9c6'), dark: new Color('#4a4b52') };
  const floorC = { light: new Color('#e0dfdd'), dark: new Color('#7c7f88') };
  return {
    group, width, depth, height,
    setTheme(t) {
      wallMat.color.copy(wall[t]);
      slabMat.color.copy(slabC[t]);
      floorMat.color.copy(floorC[t]);
    },
  };
}
