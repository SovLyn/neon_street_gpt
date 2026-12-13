import * as THREE from 'three';
import type { Layer, Palette } from './types';

// A cylindrical matte painting, not another row of world geometry. Red and
// green encode the two depth planes, blue the lamps; recolor in linear light.
function skyline(seed: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 4096;
  canvas.height = 512;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const rect = (x: number, y: number, w: number, h: number) => {
    ctx.fillRect(x, y, w, h);
    if (x + w > canvas.width) ctx.fillRect(x - canvas.width, y, w, h);
  };
  for (const near of [false, true]) {
    const ink = near ? '#00ff00' : '#ff0000';
    for (let x = 0; x < canvas.width;) {
      const width = Math.floor(18 + random() * (near ? 59 : 38));
      // Leave a saddle in the skyline along the sunset sightline.
      const gap = THREE.MathUtils.smoothstep(Math.abs(x - 240), 30, 240);
      const height = Math.floor((near ? 44 : 64) + random() ** 2 * (near ? 94 : 135) * (0.25 + gap * 0.75));
      const top = canvas.height - height;
      ctx.fillStyle = ink;
      rect(x, top, width, height);
      const crown = Math.floor(random() * 14);
      rect(x + 4, top - crown, width - 10, crown);
      if (random() < 0.23) {
        const mast = Math.floor(9 + random() * 30);
        rect(x + 8, top - crown - mast, 1.3, mast);
        rect(x + 5, top - crown - mast * 0.5, 7, 1);
        ctx.fillStyle = '#0000ff';
        rect(x + 7, top - crown - mast - 1, 3, 2);
      }
      const pitch = near ? 8 : 6;
      for (let y = top + 5; y < canvas.height - 3; y += pitch) {
        if (random() < 0.5) continue;
        ctx.fillStyle = near ? '#00ff84' : '#ff0048';
        for (let i = 3; i < width - 4; i += pitch) {
          if (random() < 0.35) rect(x + i, y, pitch - 4, 2);
        }
      }
      x += width + Math.floor(random() * 5);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

const fragmentShader = `
  varying vec3 ray;
  uniform sampler2D skyline;
  uniform vec3 horizon, zenith, orb, radiance;
  uniform float night, rain;

  void main() {
    vec3 d = normalize(ray);
    float altitude = max(d.y, 0.0);
    vec3 color = mix(horizon, zenith, 1.0 - exp(-5.2 * altitude));
    float radius = mix(0.031, 0.021, night);
    float dist = length(d - orb);
    float disk = 1.0 - smoothstep(radius - 0.001, radius + 0.001, dist);
    float halo = 0.14 * exp(-dist * 9.0) + 0.32 * exp(-dist * 46.0);
    color += radiance * (disk + halo) * (1.0 - 0.89 * rain);

    // Intersect the ray with a 100 m radius cylinder. Using the real camera
    // position here also gives the mirror its correct, lower vantage point.
    vec2 dir = d.xz / max(length(d.xz), 0.0001);
    float b = dot(cameraPosition.xz, dir);
    float t = (sqrt(max(0.0, b*b + 10000.0 - dot(cameraPosition.xz, cameraPosition.xz))) - b)
              / max(length(d.xz), 0.0001);
    vec3 hit = cameraPosition + t*d;
    float u = atan(hit.z, hit.x) / 6.2831853 + 0.5;
    // Explicit gradients avoid a blurry mip seam across the atan wrap.
    vec2 uv = vec2(u, (hit.y + 0.46) / 58.0);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    dx.x -= round(dx.x);
    dy.x -= round(dy.x);
    vec3 city = textureGrad(skyline, uv, dx, dy).rgb;
    vec3 shade = mix(zenith * 0.42, horizon, 0.09 + 0.13 * rain);
    color = mix(color, mix(shade, horizon, 0.46), city.r);
    color = mix(color, shade, city.g);
    color += vec3(1.0, 0.52, 0.21) * city.b * (0.1 + night) * (1.0 - rain * 0.42);

    // Close the view below street ends with a receding dark embankment.
    // This is far-depth sky only: it cannot cover water or receive reflections.
    if (hit.y < -0.46 && cameraPosition.y > -0.46) {
      float groundDistance = (cameraPosition.y + 0.46) / max(-d.y, 0.0001);
      vec3 ground = mix(vec3(0.055, 0.078, 0.11), zenith * 0.54, night);
      color = mix(ground, shade, smoothstep(22.0, t, groundDistance));
    }
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createSky(scene: THREE.Scene, palette: Palette, seed: number): Layer {
  const previousFog = scene.fog;
  const fog = new THREE.Fog(palette.horizon, 25, 125);
  scene.fog = fog;
  const fill = new THREE.HemisphereLight(0xc2ceff, 0x735582);
  const key = new THREE.DirectionalLight(0xbadfff);
  const uniforms = {
    skyline: { value: skyline(seed) },
    horizon: { value: new THREE.Color() },
    zenith: { value: new THREE.Color() },
    orb: { value: new THREE.Vector3() },
    radiance: { value: new THREE.Color() },
    night: { value: 1 },
    rain: { value: 0 },
  };
  const sky = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = 1000;
  scene.add(sky, fill, key);

  const nightHorizon = new THREE.Color(palette.horizon);
  const nightZenith = new THREE.Color(palette.zenith);
  const tint = new THREE.Color();
  function illuminate(hour: number, night: number, rain: number) {
    const daylight = Math.cos((hour - 12) * Math.PI / 12);
    const dusk = 1 - THREE.MathUtils.smoothstep(Math.abs(daylight), 0, 0.46);
    uniforms.night.value = night;
    uniforms.rain.value = rain;
    const horizon = uniforms.horizon.value.set(0xffebd1).lerp(tint.set(0xff905e), dusk)
      .lerp(nightHorizon, night);
    const zenith = uniforms.zenith.value.set(0x4187d2).lerp(tint.set(0x634b95), dusk)
      .lerp(nightZenith, night);
    horizon.lerp(tint.set(0x879fba), rain * (1 - night) * 0.8);
    zenith.lerp(tint.set(0x42536e), rain * (1 - night) * 0.75);
    fog.color.copy(horizon).lerp(zenith, 0.38);
    fog.far = 136 - 39 * rain;
    uniforms.orb.value.set(-0.88, 0.105 + 0.62 * Math.max(daylight, 0) + night * 0.03, -0.48).normalize();
    uniforms.radiance.value.set(0xfff7cd).lerp(tint.set(0xff9e56), dusk)
      .lerp(tint.set(0xcbe9ff), night).multiplyScalar(2.3 - night);

    fill.color.set(0xe5f3ff).lerp(tint.set(0xffc9bd), dusk).lerp(tint.set(0x9cb5ff), night);
    fill.groundColor.set(0xc3a49c).lerp(nightHorizon, night);
    fill.intensity = (1.85 - 0.84 * night) * (1 - 0.1 * rain);
    key.position.set(-Math.sin((hour - 12) * Math.PI / 12), 0.56 + Math.max(daylight, 0), 0.62);
    key.color.set(0xfff1db).lerp(tint.set(0xff9859), dusk).lerp(tint.set(0x90caff), night);
    key.intensity = (2.05 - 1.42 * night) * (1 - 0.54 * rain);
  }
  illuminate(22, 1, 0);
  return {
    update({ hour, night, rain }) { illuminate(hour, night, rain); },
    dispose() {
      scene.remove(sky, fill, key);
      if (scene.fog === fog) scene.fog = previousFog;
      uniforms.skyline.value.dispose();
      sky.geometry.dispose();
      sky.material.dispose();
      fill.dispose();
      key.dispose();
    },
  };
}
