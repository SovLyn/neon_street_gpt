import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { Frame, Palette } from './types';

const maxRipples = 16; // Matches the bounded queue in src/water.rs.
const vertex = /* glsl */ `
  uniform mat4 textureMatrix;
  varying vec4 mirror;
  varying vec3 world;
  #ifdef CANAL
    attribute vec3 swell;
    varying vec2 slope;
  #endif
  void main() {
    vec3 p = position;
    #ifdef CANAL
      p.z += swell.x;
      slope = swell.yz;
      mirror = textureMatrix * vec4(position, 1.);
    #else
      // Reflector's textureMatrix takes coordinates local to the canal mesh.
      mirror = textureMatrix * vec4(position.x, position.y + 13.5, -.45, 1.);
    #endif
    world = (modelMatrix * vec4(p, 1.)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }
`;

const common = /* glsl */ `
  varying vec4 mirror;
  varying vec3 world;
  uniform sampler2D tDiffuse;
  uniform float night, wet, time;
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
               mix(hash(i + vec2(0,1)), hash(i + 1.), f.x), f.y);
  }
  // Keep a sharp core surrounded by longer, rough vertical light trails.
  vec3 streak(vec2 uv, float spread) {
    vec2 dy = vec2(0., spread);
    vec3 core = texture2D(tDiffuse, uv).rgb;
    vec3 near = texture2D(tDiffuse, uv - dy).rgb + texture2D(tDiffuse, uv + dy).rgb;
    vec3 far = texture2D(tDiffuse, uv - dy*3.).rgb + texture2D(tDiffuse, uv + dy*3.).rgb;
    return core*.40 + near*.19 + far*.11;
  }
`;

const waterFragment = common + /* glsl */ `
  varying vec2 slope;
  uniform vec3 crest;
  uniform int rippleCount;
  uniform vec3 ripples[${maxRipples}];
  void main() {
    vec2 p = world.xz;
    // Advect small capillary waves over the simulation's coarser, moving surface.
    float wash = noise(p*vec2(1.5,5.) + vec2(time*.45, -time*.64));
    float chop = noise(p*vec2(4.,24.) + vec2(-time*.84, time*1.6) + wash);
    float spray = noise(p*vec2(11.,52.) + time*2.3);
    vec2 bend = slope*.28 + vec2((wash-.5)*.017, (chop-.5)*.065 + (wash-.5)*.054);
    bend += (spray-.5)*vec2(.009,.03)*(.3 + wet);
    float glint = 0.;
    for (int i=0; i<${maxRipples}; ++i) {
      if (i >= rippleCount) break;
      vec2 delta = p - ripples[i].xy;
      float t = ripples[i].z;
      float d = length(delta);
      float r = d - 2.25*t;
      float envelope = (1.-smoothstep(.3,2.,t)) * (1.-smoothstep(.0,.9,abs(r+.24)));
      float ring = sin(r*18.);
      bend += delta/max(d,.01) * ring * .064 * envelope;
      glint += smoothstep(.5,1.,ring)*envelope;
    }
    vec2 uv = mirror.xy/mirror.w + bend;
    vec3 reflection = streak(uv, .006 + .011*wash);
    float grazing = 1. - normalize(cameraPosition-world).y;
    vec3 deep = mix(vec3(.022,.126,.18), vec3(.004,.013,.038), night);
    vec3 col = deep * (.65+.62*wash) + reflection * (.44+.5*grazing) * (.63+.66*chop);
    float glitter = smoothstep(.76,.98, chop*.65+spray*.35);
    col += crest * (glint*1.45 + glitter*(.09+.24*wet));
    col *= .66+.34*smoothstep(7.,8.25,p.y);
    gl_FragColor = vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const roadFragment = common + /* glsl */ `
  float stripe(float d, float width) {
    float aa = max(fwidth(d)*.55, .005);
    return 1.-smoothstep(width-aa, width+aa, abs(d));
  }
  void main() {
    vec2 p = world.xz;
    vec2 q = abs(p);
    float grain = hash(floor(p*67.));
    float grit = noise(p*vec2(8.,20.));
    float rough = noise(p*vec2(1.2,2.8))*.68 + grit*.32;
    float puddles = smoothstep(.27,.71, rough);
    float tracks = stripe(abs(fract(q.y*.5)*2.-1.)-.55, .15);
    vec3 asphalt = mix(vec3(.102,.111,.136), vec3(.018,.022,.049), night);
    asphalt *= (.6+.34*grain+.43*rough-.1*tracks) * (1.-.43*wet);
    float outside = smoothstep(2.33,2.37,q.x);
    float dash = stripe(mod(q.x-3.,4.)-1., 1.) * stripe(q.y-2.,.058);
    float stop = stripe(q.x-2.16,.16) * step(0.,-p.x*p.y);
    float zebra = stripe(q.x,1.45)*stripe(mod(p.y+.4,.8)-.4,.225);
    float edge = stripe(q.y-3.76,.058);
    float white = max(max(stop,zebra),max(dash,edge)*outside);
    float amber = stripe(q.y-.103,.043)*outside;
    float paint = max(amber,white) * (.57+.24*grain+.19*grit);
    vec3 ink = mix(vec3(.82,.85,.84),vec3(1.,.52,.095), amber);
    asphalt = mix(asphalt, ink*(1.-.72*night), paint);
    vec2 uv = mirror.xy/mirror.w;
    uv += vec2((grit-.5)*.009, (grain-.5)*.035 + (rough-.5)*.046);
    vec3 reflection = streak(uv, .013 + (1.-puddles)*.017);
    float gloss = (.035+.035*puddles + wet*(.18+.42*puddles)) * (.81+.38*grain);
    gloss *= (.55+.45*night)*(1.-.48*paint);
    vec3 col = asphalt + reflection * gloss;
    col *= 1.-.48*smoothstep(3.78,4.,q.y);
    gl_FragColor = vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSurfaces(ground: THREE.Group, palette: Palette) {
  const bed = new THREE.PlaneGeometry(80, 13, 80, 13);
  const swell = new THREE.BufferAttribute(new Float32Array(81 * 14 * 3), 3);
  bed.setAttribute('swell', swell.setUsage(THREE.DynamicDrawUsage));
  const canal = new Reflector(bed, { textureWidth: 768, textureHeight: 432, multisample: 0 });
  canal.rotation.x = -Math.PI / 2;
  canal.position.set(0, -.45, 13.5);
  canal.userData.kind = 'water';
  canal.frustumCulled = false; // The road needs the capture even if the canal is offscreen.
  canal.renderOrder = -100;
  const capture = canal.onBeforeRender;
  canal.onBeforeRender = function (...args) {
    // Omit asphalt (which reads this same texture) and the undersides of the sidewalks.
    ground.visible = false;
    try { capture.apply(this, args); } finally { ground.visible = true; }
  };
  const uniforms = {
    night: { value: 1 }, wet: { value: 0 }, time: { value: 0 },
    rippleCount: { value: 0 }, ripples: { value: new Float32Array(3 * maxRipples) },
    crest: { value: new THREE.Color(palette.neon[1]) },
  };
  const water = canal.material as THREE.ShaderMaterial;
  water.defines = { CANAL: 1 };
  water.vertexShader = vertex;
  water.fragmentShader = waterFragment;
  Object.assign(water.uniforms, uniforms);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(80, 8), new THREE.ShaderMaterial({
    uniforms: water.uniforms, vertexShader: vertex, fragmentShader: roadFragment,
  }));
  road.rotation.x = -Math.PI / 2;
  ground.add(road);
  function update({ elapsed, night, rain, waves, ripples }: Frame) {
    uniforms.time.value = elapsed;
    uniforms.night.value = night;
    uniforms.wet.value = rain;
    const rings = ripples.subarray(-maxRipples * 3);
    uniforms.rippleCount.value = rings.length / 3;
    uniforms.ripples.value.set(rings);
    // PlaneGeometry starts at local +y, corresponding to z=7 after rotation.
    for (let i = 0; i < waves.length; i++) {
      const col = i % 81;
      const dx = waves[col < 80 ? i + 1 : i] - waves[col > 0 ? i - 1 : i];
      const dz = waves[i + 81 < waves.length ? i + 81 : i] - waves[i >= 81 ? i - 81 : i];
      swell.setXYZ(i, waves[i], dx * .5, dz * .5);
    }
    swell.needsUpdate = true;
  }
  return { canal, update };
}
