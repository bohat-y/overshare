/** Runs the 3D view: one room at a time, orbit camera, hover, click, keyboard, quality control. */
import {
  BoxGeometry, Color, DirectionalLight, EdgesGeometry, HalfFloatType, HemisphereLight, LineBasicMaterial, LineSegments, Mesh,
  MeshBasicMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3,
  WebGLRenderer, WebGLRenderTarget, type IUniform,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { esc } from '../lib/dom';
import { face } from '../lib/faces';
import type { Identity } from '../lib/identity';
import { clamp, damp } from '../lib/math';
import { finePointer, reduceMotion } from '../lib/motion';
import { breathe, gently, type Steps } from '../lib/steps';
import { currentTheme, onTheme, type Theme } from '../lib/theme';
import { studioLight, warmUp } from '../three/warm';
import { farmSteps } from './farm';
import { hallSteps } from './hall';
import { instanceBox, type Info, type Pickable, type Zone } from './kit';
import { trainingSteps } from './training';

export type View = 'inference' | 'training' | 'farm';
export interface Stage {
  /** Settles once the room is on screen. A room is built the first time it is opened. */
  go(view: View): Promise<void>;
  zoom(step: 1 | -1): void;
  reset(): void;
  /** Puts someone else in the visitor's place. */
  setVisitor(who: Identity): void;
  /** In the inference room: walks up to the visitor and opens their card. */
  find(): void;
}

interface Picked { pick: Pickable; index: number; top: Vector3; size: Vector3 }

const SWING = 0.62;
const NARROW = 560; // px; below this a person and their card share the width

function labelHtml({ title, detail, note, hot, portrait, rows }: Info): string {
  const last = hot ? `<em>${esc(note)}</em>` : esc(note);
  if (!portrait || !rows) return `<b>${esc(title)}</b><span>${esc(detail)}</span><br>${last}`;
  const picture = portrait.photo ? `<img alt="" src="${esc(portrait.photo)}">` : face(portrait.seed);
  const lines = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  return `<div class="who"><div class="ph">${picture}</div><div><b>${esc(title)}</b><span>${esc(detail)}</span></div></div><dl>${lines}</dl>${last}`;
}

export async function mountStage(host: HTMLElement, tip: HTMLElement, first: View, visitor: Identity): Promise<Stage> {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(Math.max(devicePixelRatio, 1.5), 2); // at least 1.5, so thin cables stay clean on low-density screens
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // nothing that casts a shadow moves
  renderer.debug.checkShaderErrors = import.meta.env.DEV; // the check waits for the graphics card
  await breathe();

  const scene = new Scene();
  const background = new Color();
  scene.background = background;
  scene.environment = await studioLight(renderer, 0.04);
  // the browser can drop everything on the graphics card, and what was drawn only once has to be redone
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    void studioLight(renderer, 0.04).then((light) => {
      scene.environment = light;
      renderer.shadowMap.needsUpdate = true;
    });
  });
  const camera = new PerspectiveCamera(30, 1, 0.5, 90);

  const sky = new HemisphereLight(0xffffff, 0xd6d4d2, 1);
  const sun = new DirectionalLight(0xfffaf4, 2);
  sun.position.set(9, 15, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(finePointer ? 4096 : 2048);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 10, bottom: -10, near: 1, far: 42 });
  scene.add(sky, sun);

  /* ---------- glow ---------- */
  const composer = new EffectComposer(renderer, new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 }));
  const bloom = new UnrealBloomPass(new Vector2(4, 4), 0.3, 0.5, 1.3);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let effects = finePointer;

  /* ---------- rooms, built the first time they are opened ---------- */
  const time: IUniform<number> = { value: 0 };
  const builders: Record<View, () => Steps<Zone>> = { inference: () => hallSteps(time, visitor), training: trainingSteps, farm: farmSteps };
  const zones = new Map<View, Zone>();
  const building = new Map<View, Promise<Zone>>();
  let zone!: Zone;
  let wanted: View = first;
  let theme: Theme = currentTheme();

  const target = new Vector3(), goalTarget = new Vector3();
  let radius = 0, goalRadius = 0, theta = 0, goalTheta = 0, phi = 0, goalPhi = 0;
  let turn = 0, tilt = 0, zoomLevel = 1, wide = 1;

  const home = (): void => {
    const v = zone.view;
    goalTarget.set(...v.target);
    goalRadius = v.radius;
    goalTheta = v.theta;
    goalPhi = v.phi;
    turn = tilt = 0;
    zoomLevel = 1;
  };

  async function build(view: View): Promise<Zone> {
    const who = visitor;
    const next = await gently(builders[view]());
    next.setTheme(theme);
    await warmUp(renderer, next.group, camera, scene, effects ? composer.readBuffer : null);
    if (who !== visitor) next.visitor?.set(visitor); // someone else came in meanwhile
    zones.set(view, next);
    next.group.visible = false;
    scene.add(next.group);
    return next;
  }

  async function open(view: View): Promise<void> {
    wanted = view;
    let next = zones.get(view);
    if (!next) {
      let job = building.get(view);
      if (!job) building.set(view, (job = build(view).finally(() => building.delete(view))));
      next = await job;
      if (wanted !== view) return; // another room was picked while this one was being built
    }
    if (zone) zone.group.visible = false;
    zone = next;
    zone.group.visible = true;
    zone.setTheme(theme);
    home();
    // arrive with a short push in, so the change of room reads as movement
    target.copy(goalTarget);
    radius = goalRadius * (reduceMotion ? 1 : 1.22);
    theta = goalTheta + (reduceMotion ? 0 : 0.26);
    phi = goalPhi;
    select(null);
    renderer.shadowMap.needsUpdate = true;
    settled = performance.now();
  }

  /* ---------- outline and label ---------- */
  const outline = new LineSegments(new EdgesGeometry(new BoxGeometry(1, 1, 1)), new LineBasicMaterial({ color: 0xff5a1f, toneMapped: false }));
  const wash = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.1, depthWrite: false }));
  outline.visible = wash.visible = false;
  scene.add(outline, wash);
  let hovered: Picked | null = null, selected: Picked | null = null;

  function mark(p: Picked | null): void {
    outline.visible = wash.visible = p !== null;
    tip.classList.toggle('on', p !== null);
    if (!p) return;
    const { position, quaternion, size } = instanceBox(p.pick.mesh, p.index);
    for (const o of [outline, wash]) {
      o.position.copy(position);
      o.quaternion.copy(quaternion);
      o.scale.copy(size).multiplyScalar(1.015).addScalar(0.015);
    }
    const info = p.pick.info(p.index);
    tip.classList.toggle('idcard', info.portrait !== undefined);
    tip.innerHTML = labelHtml(info);
  }

  function select(p: Picked | null): void {
    selected = p;
    hovered = null;
    mark(p);
    wash.visible = false; // up close the outline is enough
    if (!p) return;
    const { position } = instanceBox(p.pick.mesh, p.index);
    goalTarget.copy(position);
    goalRadius = p.pick.distance;
    zoomLevel = 1;
    turn = tilt = 0;
    goalTheta = p.pick.angle?.(p.index) ?? 0.34;
    goalPhi = 1.28;
    if (p.pick.beside && host.clientWidth <= NARROW) {
      goalTarget.x += Math.cos(goalTheta) * 0.75;
      goalTarget.z -= Math.sin(goalTheta) * 0.75;
    }
  }

  function picked(pick: Pickable, index: number): Picked {
    const { position, size } = instanceBox(pick.mesh, index);
    return { pick, index, size, top: position.setY(position.y + size.y / 2 + 0.04) };
  }

  const ray = new Raycaster(), mouse = new Vector2();
  function pickAt(x: number, y: number): Picked | null {
    const b = host.getBoundingClientRect();
    mouse.set(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(zone.picks.map((p) => p.mesh), false)[0];
    const pick = hit && zone.picks.find((p) => p.mesh === hit.object);
    if (!hit || !pick || hit.instanceId === undefined) return null;
    return picked(pick, hit.instanceId);
  }
  const same = (a: Picked | null, b: Picked | null): boolean => a?.pick === b?.pick && a?.index === b?.index;

  /* ---------- pointer ---------- */
  let drag: { x: number; y: number; turn: number; tilt: number; moved: boolean } | null = null;
  let pointer: { x: number; y: number } | null = null;
  host.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, turn, tilt, moved: false };
    host.setPointerCapture(e.pointerId);
  });
  host.addEventListener('pointermove', (e) => {
    if (!drag) {
      if (e.pointerType === 'mouse') pointer = { x: e.clientX, y: e.clientY };
      return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    host.classList.add('dragging');
    turn = clamp(drag.turn - dx * 0.0042, -SWING, SWING);
    tilt = clamp(drag.tilt - dy * 0.003, -0.4, 0.3);
    if (!selected) mark((hovered = null));
  });
  const release = (e: PointerEvent): void => {
    const was = drag;
    drag = null;
    host.classList.remove('dragging');
    if (!was || was.moved || e.type === 'pointercancel') return;
    const p = pickAt(e.clientX, e.clientY);
    if (p && !same(p, selected)) select(p);
    else { select(null); home(); }
  };
  host.addEventListener('pointerup', release);
  host.addEventListener('pointercancel', release);
  host.addEventListener('pointerleave', () => {
    pointer = null;
    if (!selected) mark((hovered = null));
  });

  /* ---------- keyboard ---------- */
  const zoom = (step: 1 | -1): void => { zoomLevel = clamp(zoomLevel * (step > 0 ? 0.82 : 1.22), 0.42, 1.25); };
  const reset = (): void => { select(null); home(); };
  host.addEventListener('keydown', (e) => {
    const actions: Record<string, () => void> = {
      ArrowLeft: () => { turn = clamp(turn - 0.14, -SWING, SWING); },
      ArrowRight: () => { turn = clamp(turn + 0.14, -SWING, SWING); },
      ArrowUp: () => { tilt = clamp(tilt - 0.09, -0.4, 0.3); },
      ArrowDown: () => { tilt = clamp(tilt + 0.09, -0.4, 0.3); },
      '+': () => zoom(1), '=': () => zoom(1), '-': () => zoom(-1), Escape: reset,
    };
    const act = actions[e.key];
    if (!act || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    act();
  });

  /* ---------- theme, size, loop ---------- */
  const applyTheme = (t: Theme): void => {
    theme = t;
    const dark = t === 'dark';
    // The tone curve used with effects darkens near-blacks, so start from a lighter grey there.
    background.set(dark ? (effects ? '#35353a' : '#151517') : '#f3f1ee');
    scene.environmentIntensity = dark ? 0.2 : 0.34;
    sky.intensity = dark ? 0.5 : 0.74;
    sun.intensity = dark ? 0.95 : 1.75;
    bloom.strength = dark ? 0.5 : 0.16;
    zone?.setTheme(t);
  };
  const resize = (): void => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    camera.aspect = w / h;
    // Narrow screens stand further back so the room still fits.
    wide = Math.max(1, 1.62 / camera.aspect);
    camera.updateProjectionMatrix();
  };

  const started = performance.now();
  const screen = new Vector3();
  let visible = true, raf = 0, last = 0, slow = 0, frames = 0, windowStart = 0, settled = started;

  function label(): void {
    const p = selected ?? hovered;
    if (!p) return;
    screen.copy(p.top).project(camera);
    const w = host.clientWidth, h = host.clientHeight;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const px = (screen.x * 0.5 + 0.5) * w, py = (-screen.y * 0.5 + 0.5) * h;
    let x = px - tw / 2, y = py - th - 10;
    if (p.pick.beside) {
      // next to a person, so the card never covers their face
      const scale = h / (2 * camera.position.distanceTo(p.top) * Math.tan((camera.fov * Math.PI) / 360));
      const gap = (p.size.x / 2) * scale + (w > NARROW ? 18 : 6);
      x = px + gap + tw + 10 < w || px < w / 2 ? px + gap : px - gap - tw;
      y = py;
    }
    x = clamp(x, 10, w - tw - 10);
    y = clamp(y, 10, h - th - 10);
    tip.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }

  function frame(now: number): void {
    raf = 0;
    if (!visible) return;
    const raw = (now - last) / 1000;
    const dt = clamp(raw || 0.016, 0.001, 0.05);
    last = now;

    // Step the quality down if the machine cannot keep up. Only settled time counts: right after
    // loading or changing room, other work on the page slows frames for a moment.
    if (now - settled > 2500) {
      frames++;
      if (now - windowStart > 1500) {
        slow = (now - windowStart) / frames > 28 ? slow + 1 : 0;
        frames = 0;
        windowStart = now;
        if (slow === 2) {
          slow = 0;
          if (ratio > 1.5) { ratio = 1.5; resize(); } else if (effects) { effects = false; applyTheme(theme); } else if (ratio > 1) { ratio = 1; resize(); }
        }
      }
    } else { frames = 0; windowStart = now; }

    const ease = damp(selected ? 4.2 : 3.6, dt);
    target.lerp(goalTarget, ease);
    radius += (goalRadius * zoomLevel * (selected ? 1 : wide) - radius) * ease;
    const sway = reduceMotion || drag || selected ? 0 : Math.sin((now - started) / 8000) * 0.09;
    theta += (goalTheta + turn + sway - theta) * ease;
    phi += (clamp(goalPhi + tilt, 0.5, 1.42) - phi) * ease;
    camera.position.set(
      target.x + radius * Math.sin(phi) * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * Math.sin(phi) * Math.cos(theta),
    );
    camera.lookAt(target);
    camera.updateMatrixWorld();

    if (!reduceMotion) {
      time.value = (now - started) / 1000;
      zone.update(now, dt);
    }
    if (pointer && !drag && !selected) {
      const p = pickAt(pointer.x, pointer.y);
      pointer = null;
      if (!same(p, hovered)) mark((hovered = p));
      host.classList.toggle('over', p !== null);
    }
    label();
    if (effects) composer.render(dt);
    else renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  const wake = (): void => {
    if (raf || !visible) return;
    last = settled = performance.now();
    raf = requestAnimationFrame(frame);
  };
  onTheme((t) => { applyTheme(t); renderer.shadowMap.needsUpdate = true; });
  applyTheme(currentTheme());
  resize();
  await open(first);
  for (const o of [outline, wash]) void warmUp(renderer, o, camera, scene, effects ? composer.readBuffer : null);
  host.append(renderer.domElement);
  new ResizeObserver(resize).observe(host);
  resize();
  new IntersectionObserver(([e]) => { visible = e?.isIntersecting ?? false; wake(); }, { rootMargin: '80px' }).observe(host);
  wake(); // the first frame does some last set-up, so draw it before anyone is looking

  const setVisitor = (who: Identity): void => {
    visitor = who;
    const place = zones.get('inference')?.visitor;
    if (!place) return; // that room is not ready yet and will start with them
    place.set(who);
    renderer.shadowMap.needsUpdate = true;
    const shown = selected ?? hovered;
    if (shown?.pick === place.pick && shown.index === place.index) tip.innerHTML = labelHtml(place.pick.info(place.index));
  };
  const find = (): void => {
    if (zone.visitor) select(picked(zone.visitor.pick, zone.visitor.index));
  };

  return { go: open, zoom, reset, setVisitor, find };
}
