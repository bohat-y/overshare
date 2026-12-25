/** Aperture: a clay bust that is scanned as you scroll through the pinned section. */
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, DoubleSide, Group, HemisphereLight,
  LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, NeutralToneMapping, NormalBlending, PerspectiveCamera, Plane, PlaneGeometry,
  Points, PointsMaterial, RingGeometry, Scene, ShaderMaterial, TorusGeometry, Vector3, VSMShadowMap, WebGLRenderer,
} from 'three';
import { $, $$ } from '../lib/dom';
import { clamp, damp, rng, smoothstep } from '../lib/math';
import { finePointer, reduceMotion } from '../lib/motion';
import { breathe, gently, type Steps } from '../lib/steps';
import { currentTheme, onTheme, type Theme } from '../lib/theme';
import { characterSteps } from '../three/character';
import { traceRadius, type Sdf } from '../three/sculpt';
import { studioLight, warmUp } from '../three/warm';

const LANDMARKS = 468;

/** Landmarks and mesh lines spread evenly over the face, denser around the eyes and mouth. */
function* meshSteps(head: Sdf): Steps<{ points: BufferGeometry; lines: BufferGeometry }> {
  const r = rng(468);
  const spots: Vector3[] = [];
  const at = (x: number, y: number): Vector3 | null => {
    const d = new Vector3(x, y, 0.9).normalize();
    const t = traceRadius(head, d.x, d.y, d.z, 1.35);
    return d.multiplyScalar(t * 1.006);
  };
  let spacing = 0.085, tries = 0;
  while (spots.length < LANDMARKS) {
    if (++tries % 4000 === 0) spacing *= 0.94;
    if (tries % 64 === 0) yield;
    const p = at((r() * 2 - 1) * 1.25, (r() * 2 - 1) * 1.15 - 0.04);
    if (!p || (p.x / 0.78) ** 2 + ((p.y + 0.12) / 0.86) ** 2 > 1 || p.z < 0.12) continue;
    const ax = Math.abs(p.x);
    const focus = Math.max(
      Math.exp(-(((ax - 0.3) / 0.2) ** 2 + ((p.y - 0.03) / 0.14) ** 2)),
      Math.exp(-((p.x / 0.26) ** 2 + ((p.y + 0.5) / 0.12) ** 2)),
      Math.exp(-((p.x / 0.12) ** 2 + ((p.y + 0.2) / 0.2) ** 2)) * 0.8,
    );
    const gap = spacing * (1 - 0.45 * focus);
    if (spots.every((q) => q.distanceToSquared(p) > gap * gap)) spots.push(p);
  }
  const seen = new Set<number>();
  const line: number[] = [];
  const mid = new Vector3();
  for (const [i, p] of spots.entries()) {
    if (i % 8 === 0) yield;
    const near = spots.map((q, j) => ({ j, d: q.distanceToSquared(p) })).sort((a, b) => a.d - b.d).slice(1, 7);
    for (const { j } of near) {
      const key = Math.min(i, j) * 1000 + Math.max(i, j);
      if (seen.has(key)) continue;
      seen.add(key);
      // Bend each line over the surface, otherwise it cuts through cheeks and lips.
      const q = spots[j]!;
      let from = p;
      for (let k = 1; k <= 3; k++) {
        mid.lerpVectors(p, q, k / 3);
        const l = mid.length();
        const to = mid.clone().multiplyScalar(Math.max(traceRadius(head, mid.x / l, mid.y / l, mid.z / l, 1.35) * 1.004, 0.1) / l);
        line.push(from.x, from.y, from.z, to.x, to.y, to.z);
        from = to;
      }
    }
  }
  const points = new BufferGeometry().setFromPoints(spots);
  const lines = new BufferGeometry();
  lines.setAttribute('position', new BufferAttribute(new Float32Array(line), 3));
  return { points, lines };
}

function dotTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff';
  x.arc(32, 32, 26, 0, 7);
  x.fill();
  return new CanvasTexture(c);
}

export async function mountAperture(): Promise<void> {
  const host = $('#head3d');
  const section = $('#aperture');
  const stage = host.closest<HTMLElement>('.apv') ?? host;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.localClippingEnabled = true;
  renderer.debug.checkShaderErrors = import.meta.env.DEV; // the check waits for the graphics card
  await breathe();

  const scene = new Scene();
  scene.environment = await studioLight(renderer, 0.05);
  // the browser can drop everything on the graphics card, and what was drawn only once has to be redone
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    void studioLight(renderer, 0.05).then((light) => {
      scene.environment = light;
      wake();
    });
  });
  const camera = new PerspectiveCamera(25, 1, 0.1, 50);
  camera.position.set(0, 0.05, 8.3);
  camera.lookAt(0, -0.32, 0);

  const sky = new HemisphereLight(0xffffff, 0x8a6f5f, 0.4);
  const key = new DirectionalLight(0xfff4ea, 2.4);
  key.position.set(-4.4, 3.6, 3.4);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(finePointer ? 2048 : 1024);
  key.shadow.radius = 6;
  key.shadow.blurSamples = 16;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 2.2, bottom: -3, near: 1, far: 14 });
  const rim = new DirectionalLight(0xff8a55, 2.6);
  rim.position.set(4, 1.6, -3);
  scene.add(sky, key, rim);

  const bust = new Group();
  const { group, head } = await gently(characterSteps(3061, { clay: true, detail: finePointer ? 2 : 1.5 }));
  bust.add(group);
  scene.add(bust);

  /* what the scan leaves behind: mesh lines and landmarks, revealed above the laser */
  const above = new Plane(new Vector3(0, 1, 0), 0);
  const { points, lines } = await gently(meshSteps(head));
  const lineMat = new LineBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.5, clippingPlanes: [above] });
  const dotMat = new PointsMaterial({ color: 0xff5a1f, map: dotTexture(), size: 0.034, transparent: true, alphaTest: 0.3, clippingPlanes: [above] });
  bust.add(new LineSegments(lines, lineMat), new Points(points, dotMat));

  /* laser: a sheet with a bright core, plus the ring where it meets the head */
  const laser = new Group();
  const sheetMat = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { tint: { value: new Color(0xff5a1f) }, gain: { value: 0.5 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 tint; uniform float gain; varying vec2 vUv; void main(){ float d = length(vUv); float a = smoothstep(1.0, 0.15, d); gl_FragColor = vec4(tint, a * a * gain); }',
  });
  const sheet = new Mesh(new PlaneGeometry(3.6, 3.6), sheetMat);
  const ringMat = new MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.95, side: DoubleSide, toneMapped: false });
  const ring = new Mesh(new RingGeometry(1.2, 1.215, 96), ringMat);
  sheet.rotation.x = ring.rotation.x = -Math.PI / 2;
  laser.add(sheet, ring);
  scene.add(laser);
  const haloMat = new MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.16 });
  const halo = new Mesh(new TorusGeometry(1.62, 0.004, 6, 160), haloMat);
  halo.rotation.x = Math.PI / 2.2;
  scene.add(halo);

  const applyTheme = (theme: Theme): void => {
    const dark = theme === 'dark';
    scene.environmentIntensity = dark ? 0.16 : 0.34;
    sky.intensity = dark ? 0.12 : 0.4;
    key.intensity = dark ? 1.7 : 2.4;
    rim.intensity = dark ? 5 : 2.6;
    haloMat.color.set(dark ? 0xffffff : 0x111111);
    sheetMat.blending = dark ? AdditiveBlending : NormalBlending;
    sheetMat.uniforms.gain!.value = dark ? 0.6 : 0.42;
    wake();
  };

  const labels = $$('.apl');
  const count = $('#apLm'), live = $('#apLv'), bar = $('#apBar');
  let tx = 0, ty = 0, mx = 0, my = 0, visible = false, shown = -1, raf = 0, last = 0;
  if (finePointer) {
    host.addEventListener('pointermove', (e) => {
      const b = host.getBoundingClientRect();
      tx = (e.clientX - b.left) / b.width - 0.5;
      ty = (e.clientY - b.top) / b.height - 0.5;
    });
    host.addEventListener('pointerleave', () => { tx = ty = 0; });
  }
  const progress = (): number => {
    const b = section.getBoundingClientRect(), run = b.height - innerHeight;
    return run > 40 ? clamp(-b.top / run) : clamp((innerHeight - b.top) / (innerHeight + b.height) * 1.5);
  };
  const resize = (): void => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake();
  };

  function wake(): void {
    if (!raf && visible) raf = requestAnimationFrame(frame);
  }

  function frame(now: number): void {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const target = progress();
    shown = shown < 0 || reduceMotion ? target : shown + (target - shown) * damp(8, dt);
    mx += (tx - mx) * damp(5, dt);
    my += (ty - my) * damp(5, dt);
    const s = clamp(shown / 0.72);
    const scanning = s > 0 && s < 1;
    const y = 1.12 - 2.16 * s;
    above.constant = -y;
    laser.position.y = y;
    laser.visible = scanning;
    // The ring hugs the head: widest at the temples, tighter at crown and chin.
    const hug = 0.42 + 0.44 * Math.sqrt(clamp(1 - ((y - 0.1) / 1.12) ** 2));
    ring.scale.set(hug * 0.96, hug * 1.02, 1);
    const idle = reduceMotion ? 0 : 1;
    bust.rotation.y = -0.62 * (1 - smoothstep(0, 1, s)) + 0.2 * Math.sin(s * Math.PI) + mx * 0.6 + Math.sin(now / 2400) * 0.035 * idle;
    bust.rotation.x = my * 0.22 + Math.sin(now / 3100) * 0.015 * idle;
    halo.rotation.z = now / 6000;
    haloMat.opacity = 0.08 + 0.14 * s;
    lineMat.opacity = 0.28 + 0.3 * (1 - Math.abs(0.5 - s) * 2);
    count.textContent = String(Math.round(LANDMARKS * s));
    live.textContent = (s < 0.5 ? 0 : (s - 0.5) * 2 * 0.998).toFixed(3);
    bar.style.width = `${(s * 100).toFixed(1)}%`;
    [0.06, 0.3, 0.55, 0.78].forEach((t, i) => labels[i]?.classList.toggle('on', shown > t));
    stage.classList.toggle('lock', shown > 0.74);
    renderer.render(scene, camera);
    if (!reduceMotion || Math.abs(target - shown) > 0.001) wake();
  }

  onTheme(applyTheme);
  applyTheme(currentTheme());
  resize();
  await warmUp(renderer, scene, camera);
  renderer.render(scene, camera); // the first frame does some last set-up, so draw it before anyone is looking
  host.append(renderer.domElement);
  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(([e]) => {
    visible = e?.isIntersecting ?? false;
    wake();
  }).observe(host);
  addEventListener('scroll', wake, { passive: true });
}
