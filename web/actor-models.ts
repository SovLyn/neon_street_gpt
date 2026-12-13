import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Palette } from './types';

type Section = readonly [x: number, bottom: number, top: number, halfWidth: number, chamfer: number];

/** Beveled cross-sections along the nose-to-tail axis, with crisp stamped edges. */
function loft(sections: readonly Section[]): THREE.BufferGeometry {
  const rings = sections.map(([x, bottom, top, width, bevel]) => [
    [x, bottom, -width + bevel], [x, bottom, width - bevel],
    [x, bottom + bevel, width], [x, top - bevel, width],
    [x, top, width - bevel], [x, top, -width + bevel],
    [x, top - bevel, -width], [x, bottom + bevel, -width],
  ]);
  const positions: number[] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8;
      positions.push(...a[j], ...b[j], ...b[k], ...a[j], ...b[k], ...a[k]);
    }
  }
  const first = rings[0];
  const last = rings[rings.length - 1];
  for (let j = 1; j < 7; j++) {
    positions.push(...first[0], ...first[j], ...first[j + 1], ...last[0], ...last[j + 1], ...last[j]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class ActorGeometry {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(geometry: THREE.BufferGeometry, tint: string | THREE.Color): void {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    flat.deleteAttribute('uv');
    const color = new THREE.Color(tint);
    const count = flat.getAttribute('position').count;
    const attr = new Float32Array(count * 3);
    for (let i = 0; i < attr.length; i += 3) {
      attr[i] = color.r;
      attr[i + 1] = color.g;
      attr[i + 2] = color.b;
    }
    flat.setAttribute('color', new THREE.BufferAttribute(attr, 3));
    this.parts.push(flat);
  }

  box(w: number, h: number, d: number, x: number, y: number, z: number, tint: string | THREE.Color): void {
    this.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), tint);
  }

  finish(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    if (!merged) throw new Error('Actor geometry attributes do not match');
    return merged;
  }
}

export interface CarModel {
  shell: THREE.BufferGeometry;
  trim: THREE.BufferGeometry;
  lamps: THREE.BufferGeometry;
  tailHeight: number;
}

const roofProfiles: readonly (readonly Section[])[] = [
  [[-1.38, .76, .99, .61, .05], [-1.17, .79, 1.34, .64, .09], [.32, .81, 1.34, .63, .09], [.88, .81, .97, .60, .05]],
  [[-1.48, .73, 1.14, .63, .06], [-1.29, .79, 1.45, .65, .08], [.61, .80, 1.45, .64, .08], [1.14, .75, .99, .62, .06]],
  [[-1.16, .71, .90, .61, .05], [-.67, .77, 1.23, .59, .08], [.17, .78, 1.24, .58, .08], [.86, .78, .88, .57, .04]],
  [[-1.2, .72, .88, .62, .05], [-.53, .76, 1.20, .61, .08], [.38, .77, 1.21, .61, .08], [.96, .78, .89, .59, .05]],
];

export function createCarModel(palette: Palette, variant: number): CarModel {
  const shell = new ActorGeometry();
  const trim = new ActorGeometry();
  const lamps = new ActorGeometry();
  const paint = new THREE.Color(['#cdaec3', '#93a5af', '#c6a683', '#6e789b'][variant])
    .lerp(new THREE.Color(palette.neon[variant] ?? '#a8d7e6'), .3);
  const roof = roofProfiles[variant];
  const boxy = variant === 1;
  const top = boxy ? 1.45 : roof[2][2];
  shell.add(loft([
    [-1.62, .35, .66, .61, .09], [-1.41, .26, .8, .72, .10], [-.95, .25, .83, .73, .09],
    [.93, .25, .83, .73, .10], [1.44, .28, boxy ? .81 : .73, .70, .09], [1.62, .37, boxy ? .73 : .68, .60, .09],
  ]), paint);
  trim.add(loft(roof), '#22394e');
  // Painted roof protrudes over the tinted cabin; slim pillars divide the glazing.
  const [rear, front] = [roof[1][0], roof[2][0]];
  shell.add(loft([
    [rear - .08, top - .09, top - .025, .54, .02], [rear, top - .09, top + .04, .61, .05],
    [front, top - .09, top + .04, .60, .05], [front + .1, top - .095, top - .028, .52, .022],
  ]), variant === 2 ? '#eee0d0' : paint);
  for (const sign of [-1, 1]) {
    const z = sign;
    for (const x of [-.98, 1.01]) {
      trim.add(new THREE.CylinderGeometry(.278, .278, .174, 12).rotateX(Math.PI / 2).translate(x, .27, z * .652), '#1b1c2b');
      trim.add(new THREE.CylinderGeometry(.153, .153, .024, 8).rotateX(Math.PI / 2).translate(x, .27, z * .744), '#a4acb9');
      trim.add(new THREE.CylinderGeometry(.058, .058, .029, 6).rotateX(Math.PI / 2).translate(x, .27, z * .759), '#3b4255');
    }
    const pillar = (rear + front) * .5;
    shell.box(.063, top - .8, .032, pillar, (top + .8) * .5, z * (boxy ? .65 : roof[1][3]), paint);
    trim.box(.028, .38, .009, pillar, .56, z * .731, '#344459');
    trim.box(.153, .03, .026, pillar - .15, .722, z * .731, '#c5b7b3');
    trim.box(1.16, .043, .027, -.004, .434, z * .733, variant === 2 ? '#9b5456' : '#393f55');
    shell.box(.18, .078, .15, .61, .925, z * .712, paint);
    trim.box(.012, .054, .106, .514, .928, z * .744, '#aebdc4');
    trim.box(.138, .04, .018, 1.27, .507, z * .702, '#da9758');
  }
  trim.box(.115, .125, 1.27, 1.565, .38, 0, '#292940');
  trim.box(.122, .115, 1.24, -1.563, .37, 0, '#292940');
  trim.box(.035, .107, .46, 1.62, .524, 0, '#232638');
  for (const y of [.491, .523, .554]) trim.box(.02, .01, .43, 1.643, y, 0, '#9ba4b0');
  // Ivory front and chartreuse rear plates, with raised fictitious number strokes.
  for (const sign of [-1, 1]) {
    trim.box(.024, .084, .224, 1.631 * sign, .423, 0, sign < 0 ? '#bdd795' : '#f0e3bd');
    for (const z of [-.061, -.024, .034, .062]) trim.box(.012, .034, .01, 1.648 * sign, .421, z, '#304059');
  }
  if (variant === 2) {
    trim.box(.26, .045, .32, -.23, top + .047, 0, '#252c3d');
    lamps.box(.19, .082, .26, -.23, top + .104, 0, '#ffcd66');
  }
  if (variant === 3) shell.box(.14, .07, 1.23, -1.44, .831, 0, paint);
  const tailHeight = boxy ? .64 : .592;
  for (const z of [-.465, .465]) {
    trim.box(.085, .146, .302, 1.574, .598, z, '#202435');
    trim.box(.076, .126, .312, -1.581, tailHeight, z, '#321f33');
    if (variant === 0 || variant === 3) {
      for (const offset of [-.062, .066]) {
        lamps.add(new THREE.CylinderGeometry(.059, .059, .024, 8).rotateZ(Math.PI / 2).translate(1.624, .601, z + offset), '#fff1d3');
      }
    } else {
      lamps.box(.024, .091, .254, 1.622, .603, z, '#fff1d3');
    }
    lamps.box(.024, .061, .26, -1.625, tailHeight, z, '#ff2c49');
    lamps.box(.023, .024, .074, -1.626, tailHeight + .048, z * .83, '#ffb168');
  }
  return { shell: shell.finish(), trim: trim.finish(), lamps: lamps.finish(), tailHeight };
}

/** Octagonal panels, alternating wet nylon and lighter stitched gore seams. */
export function createCanopy(palette: Palette, variant: number): THREE.BufferGeometry {
  const canopy = new ActorGeometry();
  const center = new THREE.Color(palette.neon[variant] ?? '#ff4391').lerp(new THREE.Color('#969ab3'), .17);
  const rim = center.clone().lerp(new THREE.Color('#25203f'), .20);
  const dark = center.clone().multiplyScalar(.69);
  const binding = center.clone().lerp(new THREE.Color('#c2cee0'), .32);
  const ring = (i: number, r: number, y: number) => new THREE.Vector3(Math.cos(i * Math.PI / 4) * r, y, Math.sin(i * Math.PI / 4) * r);
  function panel(vertices: THREE.Vector3[], color: THREE.Color): void {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flatMap((vertex) => vertex.toArray()), 3));
    geometry.computeVertexNormals();
    canopy.add(geometry, color);
  }
  for (let i = 0; i < 8; i++) {
    const a = ring(i, .36, .268);
    const b = ring(i + 1, .36, .268);
    const c = ring(i, .60, .055);
    const d = ring(i + 1, .60, .055);
    const innerC = a.clone().lerp(c, .92);
    const innerD = b.clone().lerp(d, .92);
    panel([new THREE.Vector3(0, .35, 0), b, a], i % 2 ? center : dark);
    panel([a, b, innerD, a, innerD, innerC], i % 2 ? rim : center);
    panel([innerC, innerD, d, innerC, d, c], binding);
    const rib = d.clone().sub(b);
    const mid = b.clone().addScaledVector(rib, .5);
    const seam = new THREE.CylinderGeometry(.007, .007, rib.length(), 4);
    seam.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), rib.normalize()));
    canopy.add(seam.translate(mid.x, mid.y + .007, mid.z), rim.clone().multiplyScalar(.57));
  }
  canopy.add(new THREE.CylinderGeometry(.022, .018, .071, 6).translate(0, .362, 0), '#efe0cf');
  canopy.add(new THREE.CylinderGeometry(.012, .012, .64, 5).translate(0, .002, 0), '#8a8eab');
  return canopy.finish();
}
