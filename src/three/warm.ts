/** Gets shaders ready in the background, so the first frame of a 3D view does not freeze the page. */
import {
  HalfFloatType, NoToneMapping, PerspectiveCamera, PMREMGenerator, WebGLRenderTarget,
  type Camera, type Object3D, type Scene, type Texture, type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { breathe } from '../lib/steps';

/** `target` is where the object will be drawn; shaders differ between the screen and an effects buffer. */
export async function warmUp(renderer: WebGLRenderer, object: Object3D, camera: Camera, scene: Scene | null = null, target: WebGLRenderTarget | null = null): Promise<void> {
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  const ready = renderer.compileAsync(object, camera, scene);
  renderer.setRenderTarget(before);
  await ready;
}

/** Soft studio reflections for a scene. */
export async function studioLight(renderer: WebGLRenderer, blur: number): Promise<Texture> {
  const room = new RoomEnvironment(), tone = renderer.toneMapping;
  const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType });
  renderer.toneMapping = NoToneMapping; // as the generator itself does, so the same shaders are reused
  const ready = warmUp(renderer, room, new PerspectiveCamera(), null, target);
  renderer.toneMapping = tone;
  await ready;
  target.dispose();
  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, blur);
  generator.dispose();
  room.dispose();
  await breathe();
  return texture;
}
