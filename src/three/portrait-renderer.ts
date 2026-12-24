/** Renders one character to an image. Works on the page and inside a worker. */
import {
  Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, NeutralToneMapping, PerspectiveCamera, PlaneGeometry,
  PMREMGenerator, Scene, VSMShadowMap, WebGLRenderer, type Texture,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCharacter, disposeTree } from './character';

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;

function makeCanvas(size: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(size, size);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function toBlob(canvas: AnyCanvas): Promise<Blob | null> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/webp', quality: 0.92 });
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.92));
}

interface Studio {
  renderer: WebGLRenderer;
  env: Texture;
}
let studio: Studio | null | undefined;

function getStudio(): Studio | null {
  if (studio !== undefined) return studio;
  try {
    const renderer = new WebGLRenderer({ canvas: makeCanvas(512), antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.toneMapping = NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = VSMShadowMap;
    const pmrem = new PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.05).texture;
    pmrem.dispose();
    studio = { renderer, env };
  } catch {
    studio = null;
  }
  return studio;
}

/** Returns null when WebGL is not available. */
export async function renderPortrait(seed: number, size: number): Promise<Blob | null> {
  const s = getStudio();
  if (!s) return null;
  const { renderer, env } = s;
  const big = Math.min(1024, size * 2);
  renderer.setSize(big, big, false);

  const scene = new Scene();
  const { group, backdrop, yaw } = buildCharacter(seed);
  scene.add(group);
  scene.environment = env;
  scene.environmentIntensity = 0.42;
  scene.background = new Color(backdrop);

  scene.add(new HemisphereLight(0xffffff, 0xb59a88, 0.55));
  const key = new DirectionalLight(0xfff6ee, 2.4);
  key.position.set(-3.4, 4.2, 4.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 5;
  key.shadow.blurSamples = 14;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.6, near: 1, far: 14 });
  scene.add(key);
  const rim = new DirectionalLight(0xffd9c2, 2.0);
  rim.position.set(3.6, 2.4, -3.4);
  scene.add(rim);
  const fill = new DirectionalLight(0xdfe9ff, 0.5);
  fill.position.set(3.5, 0.2, 4);
  scene.add(fill);

  // a soft pool of light behind the head
  const glow = new Mesh(
    new PlaneGeometry(14, 14),
    new MeshBasicMaterial({ color: new Color(backdrop).lerp(new Color('#ffffff'), 0.35), transparent: true, opacity: 0.75, toneMapped: false }),
  );
  glow.position.z = -4;
  glow.material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xy;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <opaque_fragment>', 'diffuseColor.a *= smoothstep(4.2, 0.4, length(vP - vec2(-0.6, 0.5)));\n#include <opaque_fragment>');
  };
  const camera = new PerspectiveCamera(24, 1, 0.1, 50);
  camera.position.set(Math.sin(yaw) * 7.4, 0.26, Math.cos(yaw) * 7.4);
  camera.lookAt(0, -0.12, 0);
  glow.quaternion.copy(camera.quaternion);
  glow.position.copy(camera.position).multiplyScalar(-0.55);
  scene.add(glow);

  renderer.render(scene, camera);
  disposeTree(scene);
  key.shadow.dispose();

  const out = makeCanvas(size);
  const ctx = out.getContext('2d') as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(renderer.domElement, 0, 0, size, size);
  return toBlob(out);
}
