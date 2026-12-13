import * as THREE from 'three';
import { createSurfaces } from './street-surfaces';
import type { Layer, Palette } from './types';

const steel = 0x66768b;
const iron = 0x273141;
const graphite = 0x161c29;
const up = new THREE.Vector3(0, 1, 0);
const sides = [-1, 1];
type Tint = THREE.ColorRepresentation;
type Part = { matrix: THREE.Matrix4; color: THREE.Color };

// Batch repeated primitives by appearance, not by fixture. Changing a light only
// updates the color buffer, leaving all the transforms and metalwork static.
function parts() {
  const items: Part[] = [];
  function place(tint: Tint, x: number, y: number, z: number, w: number, h: number, d: number,
    rotation = new THREE.Quaternion()) {
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), rotation, new THREE.Vector3(w, h, d));
    return items.push({ matrix, color: new THREE.Color(tint) }) - 1;
  }
  function beam(tint: Tint, radius: number, x: number, y: number, z: number, X: number, Y: number, Z: number) {
    const axis = new THREE.Vector3(X - x, Y - y, Z - z);
    const length = axis.length();
    place(tint, (x + X) / 2, (y + Y) / 2, (z + Z) / 2, radius, length, radius,
      new THREE.Quaternion().setFromUnitVectors(up, axis.normalize()));
  }
  function add(parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    items.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    parent.add(mesh);
    return mesh;
  }
  return { place, beam, add };
}

type Batch = ReturnType<typeof parts>;

function paving(slabs: Batch, covers: Batch) {
  const box = slabs.place;
  for (const s of sides) {
    box(iron, 0, .024, s * 5.5, 80, .24, 3);
    for (let i = 0; i < 80; i++) {
      const x = i - 39.5;
      box(0xb7bbc3, x, .09, s * 4.115, .985, .18, .23);
      for (let j = 0; j < 3; j++) {
        const tone = [0x8d91a4, 0x848da1, 0x8992a6][(i * 7 + j * 5) % 3];
        box(tone, x, .16, s * (4.7 + j * .92), .982, .04, .90);
      }
      // Raised tactile strip, with studded warning tiles at the crossing.
      box(0xd39b45, x, .184, s * 5.02, .97, .012, .23);
      if (Math.abs(x) < 1.5) {
        box(0xe6ad56, x, .184, s * 4.45, .97, .012, .32);
        for (let k = -2; k <= 2; k++) box(0xffce71, x + k * .18, .194, s * 4.45, .07, .012, .19);
      }
      if (i % 5 === 1) {
        box(graphite, x, .006, s * 3.89, .6, .012, .18);
        for (let k = -3; k <= 3; k++) box(steel, x + k * .08, .014, s * 3.89, .023, .008, .17);
      }
    }
    for (let k = -1; k <= 1; k++) box(0xf9c575, 0, .191, s * (5.02 + k * .068), 80, .01, .025);
    for (let x = -35; x < 40; x += 12) {
      covers.place(iron, x * s, .004, s * 3.03, .31, .008, .31);
      covers.place(steel, x * s, .009, s * 3.03, .27, .005, .27);
      covers.place(iron, x * s, .013, s * 3.03, .24, .005, .24);
    }
  }
}

function waterfront(boxes: Batch, pipes: Batch, reflectors: Batch, palette: Palette) {
  const box = boxes.place;
  box(iron, 0, -.46, 6.9, 80, 1.12, .2);
  box(0xa5a5aa, 0, .103, 6.95, 80, .145, .26);
  for (let x = -40; x <= 40; x += 2.5) {
    if (x < 40) box(0x525968, x + 1.25, -.21, 7.009, 2.465, .44, .044);
    box(iron, x, .68, 6.81, .087, 1.01, .087);
    box(steel, x, .24, 6.81, .16, .12, .16);
    box(steel, x, 1.19, 6.81, .13, .068, .13);
    if (x % 5 === 0) {
      box(graphite, x, -.25, 7.074, .28, .87, .14);
      box(iron, x, .09, 7.079, .42, .156, .074);
      reflectors.place(palette.neon[1], x, .086, 7.126, .29, .048, .02);
      reflectors.place(0xffae52, x, 1.073, 6.81, .096, .065, .096);
    }
  }
  for (const y of [.43, .72, 1.165]) {
    pipes.beam(y > 1 ? steel : iron, y > 1 ? .042 : .019, -40, y, 6.81, 40, y, 6.81);
  }
}

function powerLines(boxes: Batch, pipes: Batch) {
  const span = 18;
  for (let x = -33; x <= 39; x += span) {
    const z = -4.64;
    pipes.place(steel, x, 3.8, z, .083, 7.3, .083);
    boxes.place(iron, x, 7.14, z, .11, .106, 1.54);
    boxes.place(iron, x, 6.14, z, .12, .11, .94);
    pipes.place(steel, x + .27, 5.84, z, .186, .68, .186);
    for (const offset of [-.6, .02, .6]) {
      const h = offset === .02 ? 6.28 : 7.3;
      pipes.place(0x96a4b3, x, h - .065, z + offset, .05, .20, .05);
      if (x + span > 39) continue;
      const sag = (t: number) => h - (3.1 + offset) * t * (1 - t);
      for (let k = 0; k < 12; k++) {
        const a = k / 12, b = (k + 1) / 12;
        pipes.beam(graphite, offset === .02 ? .021 : .013,
          x + span * a, sag(a), z + offset, x + span * b, sag(b), z + offset);
      }
    }
  }
}

// Lamp halos are camera-facing, while pools are cut at the curb and resume at
// sidewalk height. Neither needs a per-pixel light or expensive shadow map.
function glowMaterial(halo: boolean) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    defines: halo ? { HALO: 1 } : {},
    vertexShader: `
      varying vec3 tint;
      varying vec2 local;
      void main() {
        tint = instanceColor;
        local = position.xy * 2.;
        #ifdef HALO
          vec4 p = modelViewMatrix * instanceMatrix[3];
          p.xy += position.xy * 2.6;
          p.z += .27;
        #else
          vec4 w = instanceMatrix * vec4(position,1.);
          w.y = abs(w.z) > 4. ? .2 : .018;
          vec4 p = modelViewMatrix * w;
        #endif
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying vec2 local;
      void main() {
        float d = length(local);
        float alpha = max(0.,1.-d);
        #ifdef HALO
          alpha = alpha*alpha*.24 + .45*exp(-d*10.);
        #else
          alpha = alpha*alpha*.22;
        #endif
        gl_FragColor = vec4(tint,alpha);
        #include <colorspace_fragment>
      }`,
  });
}

export function createStreet(scene: THREE.Scene, palette: Palette, onRipple: (x: number, z: number) => void): Layer {
  const group = new THREE.Group();
  const ground = new THREE.Group();
  const surfaces = createSurfaces(ground, palette);
  group.add(ground, surfaces.canal);
  scene.add(group);
  const targets: THREE.Object3D[] = [surfaces.canal];
  const cube = new THREE.BoxGeometry();
  const tube = new THREE.CylinderGeometry(1, 1, 1, 10);
  const matte = new THREE.MeshLambertMaterial();
  const lit = new THREE.MeshBasicMaterial();
  const slabs = parts(), covers = parts(), boxes = parts(), pipes = parts(), markers = parts();
  paving(slabs, covers);
  slabs.add(ground, cube, matte);
  covers.add(ground, new THREE.CylinderGeometry(1, 1, 1, 20), matte);
  waterfront(boxes, pipes, markers, palette);
  powerLines(boxes, pipes);
  const box = boxes.place;
  const signalLenses = parts();
  const signalColors = [new THREE.Color(0xff2213), new THREE.Color(0xffad18), new THREE.Color(0x15ffb4)];
  for (const s of sides) {
    const x = 2.52 * s;
    const z = -4.36 * s;
    const mast = x - s * .54;
    pipes.place(steel, mast, 2.43, z, .073, 4.5, .073);
    pipes.place(iron, mast, .6, z, .12, .84, .12);
    pipes.beam(steel, .055, mast, 4.43, z, x, 4.43, -s * 1.62);
    pipes.beam(steel, .031, mast, 3.86, z, x - s * .36, 4.43, -s * 3.46);
    box(steel, x - s * .096, 4.22, -s * 2.11, .074, .44, .08);
    box(steel, x, 4.01, -s * 2.11, .23, .57, 1.43);
    box(graphite, x + .112 * s, 4.01, -s * 2.11, .09, .5, 1.35);
    const facing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    for (let k = 0; k < 3; k++) {
      const p = (-2.11 + .43 * (k - 1)) * s;
      box(iron, x + .236 * s, 4.18, p, .2, .046, .36);
      signalLenses.place(signalColors[k], x + .184 * s, 4.00, p, .157, .072, .157, facing);
    }
    pipes.place(iron, -1.76 * s, .56, z, .08, .75, .08);
    pipes.place(0xe0ae6b, -1.76 * s, .81, z, .085, .081, .085);
  }
  const signals = signalLenses.add(group, tube, lit);
  const bulbs = parts(), halos = parts(), pools = parts();
  const lamps: { enabled: boolean; tint: THREE.Color }[] = [];
  const proxy = new THREE.MeshBasicMaterial({ visible: false });
  const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  for (const s of sides) {
    for (let x = -35 + s * 2.5; x < 40; x += 14) {
      const z = s * 4.38;
      const head = s * 3.4;
      const tint = new THREE.Color(s > 0 ? 0xffbd75 : 0xd7f6ff).lerp(new THREE.Color(palette.neon[s > 0 ? 2 : 1]), .28);
      const index = lamps.push({ enabled: true, tint }) - 1;
      pipes.place(iron, x, 2.21, z, .065, 4.06, .065);
      pipes.place(steel, x, .26, z, .168, .16, .168);
      pipes.place(iron, x, .58, z, .107, .56, .107);
      pipes.place(steel, x, 3.98, z, .088, .16, .088);
      pipes.beam(iron, .065, x, 4.22, z, x, 4.51, s * 4.04);
      pipes.beam(iron, .065, x, 4.51, s * 4.04, x, 4.51, head);
      box(iron, x, 4.475, head, .46, .14, .86);
      box(steel, x, 4.413, head, .49, .045, .88);
      bulbs.place(tint, x, 4.34, head, .418, .113, .795);
      halos.place(tint, x, 4.31, head, 1, 1, 1);
      pools.place(tint, x, 0, head, 7, 6, 1, flat);
      // Generous pick volumes for the narrow shaft and the projecting lantern.
      for (const top of [true, false]) {
        const hitBox = new THREE.Mesh(cube, proxy);
        hitBox.position.set(x, top ? 4.34 : 2.22, top ? head : z);
        hitBox.scale.set(top ? .83 : .42, top ? .67 : 4.1, top ? 1.56 : .43);
        hitBox.userData = { kind: 'lamp', index };
        group.add(hitBox);
        targets.push(hitBox);
      }
    }
  }
  boxes.add(group, cube, matte);
  pipes.add(group, tube, matte);
  const markersMaterial = new THREE.MeshBasicMaterial();
  markers.add(group, cube, markersMaterial);
  const lenses = bulbs.add(group, cube, lit);
  const radiance = halos.add(group, new THREE.PlaneGeometry(), glowMaterial(true));
  // Place a row of vertices on either side of the curb for the small height step.
  const lightPools = pools.add(ground, new THREE.PlaneGeometry(1, 1, 1, 40), glowMaterial(false));
  const color = new THREE.Color();
  function updateLamps(night: number) {
    markersMaterial.color.setScalar(.38 + night * 1.32);
    lamps.forEach(({ enabled, tint }, i) => {
      const power = enabled ? .43 + 1.07 * night : 0;
      lenses.setColorAt(i, enabled ? color.copy(tint).multiplyScalar(2.8 * power) : color.setHex(0x343744));
      color.copy(tint).multiplyScalar(power);
      radiance.setColorAt(i, color);
      lightPools.setColorAt(i, color);
    });
    for (const mesh of [lenses, radiance, lightPools]) mesh.instanceColor!.needsUpdate = true;
  }
  let lastNight = -1, lastLight = -1;
  return {
    targets,
    hit({ object, point }) {
      if (object === surfaces.canal) {
        onRipple(point.x, point.z);
      } else if (object.userData.kind === 'lamp') {
        const lamp = lamps[object.userData.index];
        lamp.enabled = !lamp.enabled;
        updateLamps(Math.max(0, lastNight));
      }
    },
    update(frame) {
      surfaces.update(frame);
      if (lastNight !== frame.night) {
        lastNight = frame.night;
        updateLamps(lastNight);
      }
      if (lastLight !== frame.light) {
        lastLight = frame.light;
        for (let i = 0; i < signals.count; i++) {
          const k = i % 3;
          signals.setColorAt(i, color.copy(signalColors[k]).multiplyScalar(lastLight === k ? 4.6 : .041));
        }
        signals.instanceColor!.needsUpdate = true;
      }
    },
    dispose() {
      group.removeFromParent();
      const resources = new Set<THREE.BufferGeometry | THREE.Material>();
      group.traverse(node => {
        if (node instanceof THREE.InstancedMesh) node.dispose();
        if (!(node instanceof THREE.Mesh)) return;
        resources.add(node.geometry);
        if (node !== surfaces.canal) resources.add(node.material);
      });
      surfaces.canal.dispose(); // Includes its private HDR render target and shader.
      resources.forEach(resource => resource.dispose());
      targets.length = 0;
      group.clear();
    },
  };
}
