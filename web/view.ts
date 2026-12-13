import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import type { Frame, Layer } from './types';

const radians = THREE.MathUtils.degToRad;

export function createView(canvas: HTMLCanvasElement) {
  const scene = new THREE.Scene();
  // Retain the presented frame so P can capture it between RAFs without
  // advancing the camera, simulation, or reflection passes a second time.
  const renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.NoToneMapping;
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.rotateSpeed = 0.35;
  controls.zoomSpeed = 0.75;
  controls.minDistance = 22;
  controls.maxDistance = 34.5;
  controls.minPolarAngle = radians(74);
  controls.maxPolarAngle = radians(82);
  controls.minAzimuthAngle = radians(-28);
  controls.maxAzimuthAngle = radians(28);
  controls.target.set(0, 2.95, -3.3);
  camera.position.setFromSphericalCoords(34.5, radians(80.3), radians(25.5)).add(controls.target);
  controls.update();

  const composer = new EffectComposer(renderer);
  // Favor a soft halo from the brightest sources over a strong blur across the sign faces.
  const bloom = new UnrealBloomPass(new THREE.Vector2(), 0.39, 0.42, 0.99);
  const fxaa = new ShaderPass({
    ...FXAAShader,
    // This buffer has no mipmaps; explicit LOD avoids derivatives in divergent edge searches.
    fragmentShader: FXAAShader.fragmentShader.replace('texture( tex2D, uv )', 'textureLod( tex2D, uv, 0.0 )'),
  });
  const film = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, chroma: { value: false }, grain: { value: false } },
    vertexShader: FXAAShader.vertexShader,
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse;
      uniform bool chroma, grain;
      varying vec2 vUv;
      void main() {
        vec4 color = texture(tDiffuse, vUv);
        if (chroma) {
          vec2 radial = vUv - 0.5;
          vec2 offset = radial * dot(radial, radial) * 0.006;
          color.r = texture(tDiffuse, vUv + offset).r;
          color.b = texture(tDiffuse, vUv - offset).b;
        }
        if (grain) {
          // Hash only the screen pixel, so the pattern stays still in a paused scene.
          vec3 p = fract(gl_FragCoord.xyx * 0.1031);
          p += dot(p, p.yzx + 33.33);
          float noise = fract((p.x + p.y) * p.z) - 0.5;
          color.rgb = clamp(color.rgb + 0.032 * noise, 0.0, 1.0);
        }
        gl_FragColor = color;
      }
    `,
  });
  film.enabled = false;
  film.needsSwap = false; // The final pass writes directly to the canvas, not the other buffer.
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // FXAA and the optional photo filters both operate after sRGB conversion.
  composer.addPass(fxaa);
  composer.addPass(film);

  function resize() {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    // Cap both retina scaling and the total number of HDR pixels on large screens.
    const ratio = Math.min(window.devicePixelRatio, 1.75, Math.sqrt(3_600_000 / (w * h)));
    const width = Math.max(1, Math.round(w * ratio));
    const height = Math.max(1, Math.round(h * ratio));
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    fxaa.uniforms.resolution.value.set(1 / width, 1 / height);
    camera.aspect = w / h;
    // Keep the wider vertical framing without exposing too much of the block ends (x = ±40).
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.min(0.39, 0.61 / camera.aspect)));
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  const owners = new Map<THREE.Object3D, Layer>();
  let targets: THREE.Object3D[] = [];
  function setLayers(layers: Layer[]) {
    owners.clear();
    for (const layer of layers) {
      if (!layer.hit) continue;
      for (const target of layer.targets ?? []) owners.set(target, layer);
    }
    targets = [...owners.keys()];
    canvas.style.cursor = '';
  }

  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  function pick(x: number, y: number) {
    const rect = canvas.getBoundingClientRect();
    mouse.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    if (Math.abs(mouse.x) > 1 || Math.abs(mouse.y) > 1) return;
    ray.setFromCamera(mouse, camera);
    return ray.intersectObjects(targets, false).find(({ object }) => {
      for (let node: THREE.Object3D | null = object; node; node = node.parent) {
        if (!node.visible) return false;
        if (node === scene) return true;
      }
      return false;
    });
  }

  let photo = false;
  let press: { id: number; x: number; y: number; dragged: boolean } | undefined;
  canvas.addEventListener('pointerdown', e => {
    if (photo || !e.isPrimary || e.button !== 0) {
      press = undefined;
      return;
    }
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, dragged: false };
  });
  canvas.addEventListener('pointermove', e => {
    if (photo) return;
    if (press) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) {
        press.dragged = true;
        canvas.style.cursor = 'grabbing';
      }
    } else if (!e.buttons) {
      canvas.style.cursor = pick(e.clientX, e.clientY) ? 'pointer' : '';
    }
  });
  canvas.addEventListener('pointercancel', () => {
    press = undefined;
    canvas.style.cursor = '';
  });
  canvas.addEventListener('pointerup', e => {
    if (!press || e.pointerId !== press.id) return;
    const { x, y, dragged } = press;
    press = undefined;
    canvas.style.cursor = '';
    if (photo || dragged || Math.hypot(x - e.clientX, y - e.clientY) > 4) return;
    const hit = pick(e.clientX, e.clientY);
    if (!hit) return;
    const layer = owners.get(hit.object);
    const kind = hit.object.userData.kind;
    if (!layer?.hit || (kind !== 'lamp' && kind !== 'sign' && kind !== 'water')) return;
    layer.hit(hit);
    canvas.dataset.hit = kind;
    canvas.style.cursor = 'pointer';
  });

  if (new URLSearchParams(location.search).has('qa')) {
    type Picker = (kind: string) => { x: number; y: number } | null;
    (window as Window & { __pick?: Picker }).__pick = kind => {
      if (photo) return null;
      const rect = canvas.getBoundingClientRect();
      function probe(u: number, v: number) {
        const x = Math.round(rect.left + u * rect.width);
        const y = Math.round(rect.top + v * rect.height);
        if (document.elementFromPoint(x, y) !== canvas) return null;
        return pick(x, y)?.object.userData.kind === kind ? { x, y } : null;
      }
      // Start with projected geometry centers, then sample exposed portions
      // (particularly the canal, whose center can lie behind the UI dock).
      const center = new THREE.Vector3();
      for (const target of targets) {
        if (target.userData.kind !== kind) continue;
        new THREE.Box3().setFromObject(target).getCenter(center).project(camera);
        if (Math.abs(center.z) > 1) continue;
        const point = probe((center.x + 1) / 2, (1 - center.y) / 2);
        if (point) return point;
      }
      for (let row = 1; row < 32; row++) {
        for (let col = 1; col < 48; col++) {
          const point = probe(col / 48, row / 32);
          if (point) return point;
        }
      }
      return null;
    };
  }

  function setFilters(chroma: boolean, grain: boolean) {
    film.uniforms.chroma.value = chroma;
    film.uniforms.grain.value = grain;
  }

  function render(frame: Frame, inPhoto: boolean) {
    if (photo !== inPhoto) {
      photo = inPhoto;
      press = undefined;
      canvas.style.cursor = '';
    }
    controls.update();
    bloom.strength = 0.13 + 0.26 * frame.night;
    film.enabled = photo && (film.uniforms.chroma.value || film.uniforms.grain.value);
    composer.render();
  }

  function exportPNG() {
    canvas.toBlob(blob => {
      if (!blob) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'neon-street.png';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
    }, 'image/png');
  }

  return { scene, setLayers, render, exportPNG, setFilters };
}
