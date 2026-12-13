import init, { Simulation } from '../pkg/neon';
import { createActors } from './actors';
import { createShops } from './shops';
import { createSky } from './sky';
import { createStreet } from './street';
import { palettes } from './themes';
import type { Frame, Layer, Settings } from './types';
import { createUI } from './ui';
import { readSettings, saveSettings } from './url';
import { createView } from './view';
import './style.css';

function snapshot(sim: Simulation): Frame {
  const [hour, night, rain, light, elapsed, event, eventProgress] = sim.state();
  return {
    hour, night, rain, light, elapsed, event, eventProgress,
    cars: sim.cars(), people: sim.people(), drops: sim.rain(),
    waves: sim.waves(), ripples: sim.ripples(),
  };
}

async function start() {
  await init();
  const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
  const view = createView(canvas);
  const settings = readSettings();
  const qa = new URLSearchParams(location.search).has('qa');
  const newWorld = () => new Simulation(settings.seed, settings.hour, settings.rain);
  let sim = newWorld();
  let layers: Layer[] = [];
  function rebuild() {
    for (const layer of layers) layer.dispose();
    const palette = palettes[settings.theme];
    layers = [
      createSky(view.scene, palette, settings.seed),
      createShops(view.scene, sim.buildings(), palette, settings.seed),
      createStreet(view.scene, palette, (x, z) => sim.ripple(x, z)),
      createActors(view.scene, palette),
    ];
    view.setLayers(layers);
  }
  rebuild();

  // Manual changes are serialized at the next frame, not on every pointer event.
  let dirty = false;
  function change(patch: Partial<Settings>) {
    const { seed, theme } = settings;
    Object.assign(settings, patch);
    if (seed !== settings.seed) {
      sim.free();
      sim = newWorld();
    } else {
      if (patch.hour !== undefined) sim.set_hour(settings.hour);
      if (patch.rain !== undefined) sim.set_rain(settings.rain);
    }
    if (theme !== settings.theme || seed !== settings.seed) rebuild();
    dirty = true;
  }
  const ui = createUI(document.querySelector<HTMLElement>('#ui')!, {
    change,
    share: async () => saveSettings(settings),
    setFilters: (chroma, grain) => view.setFilters(chroma, grain),
    exportPNG: () => view.exportPNG(),
  });
  let last = performance.now();
  let savedAt = last;
  function draw(now: number) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (!settings.photo) sim.tick(dt, settings.auto);
    const frame = snapshot(sim);
    settings.hour = frame.hour;
    for (const layer of layers) layer.update(frame);
    view.render(frame, settings.photo);
    ui.sync(settings);
    if (dirty || (settings.auto && !settings.photo && now - savedAt >= 1000)) {
      saveSettings(settings);
      dirty = false;
      savedAt = now;
    }
    if (qa) {
      canvas.dataset.state = JSON.stringify({ ...settings, elapsed: frame.elapsed,
        night: frame.night, wet: frame.rain, ripples: frame.ripples.length / 3 });
    }
    requestAnimationFrame(draw);
  }
  draw(last);
  canvas.dataset.ready = 'true';
  document.querySelector('#boot')!.remove();
}

start().catch((error: unknown) => {
  console.error(error);
  document.querySelector('#boot')!.textContent = '街区加载失败。请检查网络及浏览器的 WebGL 2、WebAssembly 支持后刷新。';
});
