import * as THREE from 'three';
import { ActorGeometry, createCanopy, createCarModel } from './actor-models';
import type { Frame, Layer, Palette } from './types';

class InstanceBatch {
  private mesh: THREE.InstancedMesh;
  private capacity: number;

  constructor(
    private readonly parent: THREE.Group,
    private readonly geometry: THREE.BufferGeometry,
    private readonly material: THREE.Material,
    name: string,
    capacity: number,
    private readonly renderOrder: number,
  ) {
    this.capacity = capacity;
    this.mesh = this.allocate(name);
  }

  private allocate(name: string): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, this.capacity);
    mesh.name = name;
    mesh.renderOrder = this.renderOrder;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Traffic wraps at the block boundaries and capacity can change under us.
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.parent.add(mesh);
    return mesh;
  }

  reserve(size: number): void {
    if (size > this.capacity) {
      this.capacity = Math.max(size, this.capacity * 2);
      this.parent.remove(this.mesh);
      const name = this.mesh.name;
      this.mesh.dispose();
      this.mesh = this.allocate(name);
    }
    this.mesh.count = 0;
  }

  add(transform: THREE.Object3D): void {
    transform.updateMatrix();
    this.mesh.setMatrixAt(this.mesh.count++, transform.matrix);
  }

  upload(): void {
    if (this.mesh.count === 0) return;
    const matrices = this.mesh.instanceMatrix;
    matrices.clearUpdateRanges();
    matrices.addUpdateRange(0, this.mesh.count * matrices.itemSize);
    matrices.needsUpdate = true;
  }
}

const glowVertexShader = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

function effect(color: string, fragment: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { tint: { value: new THREE.Color(color) }, strength: { value: 0 }, wet: { value: 0 } },
    vertexShader: glowVertexShader,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform vec3 tint;
      uniform float strength;
      uniform float wet;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(123.3, 67.5))) * 17317.13); }
      float gaussian(float x) { return exp(-x * x); }
      void main() {
        ${fragment}
        gl_FragColor = vec4(tint, clamp(glow * strength, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function contactShadow(fragment: string): THREE.ShaderMaterial {
  // A black alpha mask leaves the underlying surface detail intact. FrontSide
  // keeps it out of the canal capture, which views the street from below.
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { strength: { value: 0 } },
    vertexShader: glowVertexShader,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float strength;
      void main() {
        vec2 p = abs(vUv * 2.0 - 1.0);
        ${fragment}
        gl_FragColor = vec4(0.0, 0.0, 0.0, mask * strength);
      }
    `,
  });
}

function createUfo(parent: THREE.Group, palette: Palette): (frame: Frame) => void {
  const ufo = new THREE.Group();
  ufo.name = 'Passing saucer';
  ufo.visible = false;
  parent.add(ufo);
  const hull = new ActorGeometry();
  hull.add(new THREE.LatheGeometry([
    new THREE.Vector2(0, -.33), new THREE.Vector2(.72, -.33), new THREE.Vector2(1.48, -.16),
    new THREE.Vector2(1.72, -.02), new THREE.Vector2(1.68, .09), new THREE.Vector2(.85, .32),
    new THREE.Vector2(.61, .33), new THREE.Vector2(0, .33),
  ], 24), '#555582');
  hull.add(new THREE.TorusGeometry(1.65, .044, 6, 24).rotateX(Math.PI / 2).translate(0, .058, 0), '#a4a2ba');
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .34 });
  ufo.add(new THREE.Mesh(hull.finish(), metal));
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(.69, 16, 8).scale(1, .73, 1),
    new THREE.MeshStandardMaterial({ color: '#233d57', emissive: palette.neon[1], emissiveIntensity: .23, roughness: .18, metalness: .12 }));
  canopy.position.y = .28;
  ufo.add(canopy);
  const lights = new ActorGeometry();
  for (let i = 0; i < 16; i++) {
    const angle = i / 16 * Math.PI * 2;
    const bulb = new THREE.SphereGeometry(.059, 6, 4).scale(1, .68, 1).translate(1.61 * Math.cos(angle), -.07, 1.61 * Math.sin(angle));
    lights.add(bulb, palette.neon[i % 2] ?? '#4efaff');
  }
  lights.add(new THREE.CylinderGeometry(.49, .43, .08, 18).translate(0, -.351, 0), palette.neon[1] ?? '#4efaff');
  ufo.add(new THREE.Mesh(lights.finish(), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.25, 2.25, 2.25), vertexColors: true })));
  const beamMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { tint: { value: new THREE.Color(palette.neon[1] ?? '#4efaff') }, alpha: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vNorm;
      varying vec3 vEye;
      void main() {
        vUv = uv;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vEye = -view.xyz;
        vNorm = normalMatrix * normal;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vNorm;
      varying vec3 vEye;
      uniform vec3 tint;
      uniform float alpha;
      void main() {
        float edge = abs(dot(normalize(vNorm), normalize(vEye)));
        gl_FragColor = vec4(tint, edge * edge * smoothstep(0.0, .85, vUv.y) * alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.35, 1.82, 5, 28, 1, true), beamMat);
  beam.position.y = -2.84;
  ufo.add(beam);
  return (frame) => {
    ufo.visible = frame.event === 1;
    if (!ufo.visible) return;
    const progress = frame.eventProgress;
    const arc = Math.sin(Math.PI * progress);
    ufo.position.set(-47 + progress * 94, 7.65 + arc * 1.72 + Math.sin(frame.elapsed * 2.2) * .13, -2 + arc * 5);
    ufo.rotation.set(.16 + .08 * Math.sin(progress * Math.PI * 2), frame.elapsed * 2.2, Math.sin(progress * Math.PI * 2) * .15);
    beamMat.uniforms.alpha.value = arc * arc * (.12 + .03 * Math.sin(frame.elapsed * 11));
  };
}

export function createActors(scene: THREE.Scene, palette: Palette): Layer {
  const root = new THREE.Group();
  root.name = 'Traffic, pedestrians and weather';
  scene.add(root);
  const transform = new THREE.Object3D();
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisZ = new THREE.Vector3(0, 0, 1);
  const limbDirection = new THREE.Vector3();
  const batches: InstanceBatch[] = [];
  function batch(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, slots = 16, renderOrder = 0): InstanceBatch {
    const instances = new InstanceBatch(root, geometry, material, name, slots, renderOrder);
    batches.push(instances);
    return instances;
  }
  const paintedMetal = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .34, metalness: .2, clearcoat: .62 });
  const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .56, metalness: .12 });
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const cars = Array.from({ length: 4 }, (_, variant) => {
    const model = createCarModel(palette, variant);
    const label = ['Kei hatchback', 'Kei van', 'Amber cab', 'Retro coupe'][variant];
    return {
      shell: batch(label, model.shell, paintedMetal),
      trim: batch(`${label} trim`, model.trim, trim),
      lamps: batch(`${label} lenses`, model.lamps, lampMat),
      tailHeight: model.tailHeight,
    };
  });

  const headMat = effect('#ffe5bd', /* glsl */`
    float taper = .078 + vUv.x * .29;
    float cones = gaussian((abs(vUv.y - .5) - .16 * (1.0 - vUv.x)) / taper);
    float envelope = smoothstep(0.0, .08, vUv.x) * pow(1.0 - vUv.x, 1.8);
    float shoulder = 1.0 - smoothstep(.32, .5, abs(vUv.y - .5));
    float grain = mix(.68, 1.0, hash(floor(vUv * vec2(100., 42.))));
    float glow = cones * envelope * shoulder * mix(grain, 1.0, wet);
  `);
  const redGroundMat = effect('#ff2d52', /* glsl */`
    float width = .095 + .09 * (1.0 - vUv.x);
    float bands = gaussian((abs(vUv.y - .5) - .18) / width);
    float grain = .5 + .5 * hash(floor(vUv * vec2(56., 26.)));
    float glow = pow(vUv.x, 2.2) * (1.0 - smoothstep(.91, 1.0, vUv.x)) * bands * grain;
  `);
  const redAirMat = effect('#ff3653', /* glsl */`
    float taper = .035 + vUv.x * .17;
    float distance = abs(vUv.y - .5);
    float line = gaussian(distance / taper);
    float halo = gaussian(distance / (taper * 1.9));
    float glow = pow(vUv.x, 2.7) * (.78 * line + .22 * halo);
  `);
  const vehicleShadowMat = contactShadow(/* glsl */`
    vec2 bodyEdge = max(p - vec2(.29, .13), 0.0) / vec2(.71, .87);
    float chassis = 1.0 - smoothstep(.43, 1.0, length(bodyEdge));
    // The absolute UVs repeat a tighter pad at all four tire contact patches.
    float tires = 1.0 - smoothstep(.15, 1.0, length((p - vec2(.54, .64)) / vec2(.19, .29)));
    float mask = 1.0 - (1.0 - .80 * chassis) * (1.0 - .74 * tires);
  `);
  const footShadowMat = contactShadow(/* glsl */`
    float mask = 1.0 - smoothstep(.14, 1.0, length(p));
  `);
  const roadPlane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  // Draw after opaque surfaces and before the additive light decals.
  const vehicleShadows = batch('Vehicle contact shadows', roadPlane, vehicleShadowMat, 16, -1);
  const footShadows = batch('Foot contact shadows', roadPlane, footShadowMat, 48, -1);
  const headPools = batch('Headlight cones on asphalt', roadPlane, headMat);
  const redPools = batch('Tail lamp reflections', roadPlane, redGroundMat);
  const redRibbons = batch('Twin rear light ribbons', new THREE.PlaneGeometry(1, 1), redAirMat, 32);

  const coatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84, emissive: '#40354b', emissiveIntensity: 0 });
  const coat = new ActorGeometry();
  coat.add(new THREE.CylinderGeometry(.206, .256, .55, 8).scale(.70, 1, 1).translate(0, 1.11, 0), '#332a48');
  coat.add(new THREE.CylinderGeometry(.105, .13, .132, 8).translate(0, 1.415, 0), '#504461');
  coat.add(new THREE.IcosahedronGeometry(.151, 1).scale(.96, 1.11, .91).translate(.032, 1.585, 0), '#91717b');
  coat.add(new THREE.SphereGeometry(.158, 8, 4, 0, Math.PI * 2, 0, Math.PI * .58).scale(.96, 1.03, .96).translate(.014, 1.622, 0), '#282033');
  coat.box(.214, .055, .299, .06, 1.423, 0, '#5d4c65');
  const walkers = batch('Pedestrian silhouettes', coat.finish(), coatMat, 32);
  const legMat = new THREE.MeshStandardMaterial({ color: '#232039', roughness: .92, emissive: '#33334c', emissiveIntensity: 0 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: '#3d304d', roughness: .86, emissive: '#40354b', emissiveIntensity: 0 });
  const legs = batch('Walker legs', new THREE.CylinderGeometry(.055, .072, 1, 6), legMat, 128);
  const arms = batch('Walker arms', new THREE.CylinderGeometry(.049, .067, 1, 6), sleeveMat, 128);
  const boots = batch('Walker shoes', new THREE.BoxGeometry(.24, .105, .132), legMat, 64);
  const bagShape = new ActorGeometry();
  bagShape.box(.205, .25, .11, 0, -.10, 0, '#463355');
  bagShape.add(new THREE.TorusGeometry(.085, .011, 5, 10).scale(1, .86, 1), '#967481');
  const bags = batch('Shoulder bags', bagShape.finish(), coatMat, 16);
  const umbrellaMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .48, emissive: '#44435f', emissiveIntensity: 0, side: THREE.DoubleSide });
  const umbrellas = Array.from({ length: 4 }, (_, i) => batch('Octagonal umbrellas', createCanopy(palette, i), umbrellaMat, 16));

  const rainMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  let dropCapacity = 0;
  let dropPositions = new Float32Array(0);
  const rainLines = new THREE.LineSegments(new THREE.BufferGeometry(), rainMat);
  rainLines.name = 'Windswept rain';
  rainLines.visible = false;
  rainLines.frustumCulled = false;
  root.add(rainLines);
  function updateRain(frame: Frame): void {
    const count = Math.floor(frame.drops.length / 3);
    rainLines.visible = frame.rain > .005 && count > 0;
    if (!rainLines.visible) return;
    if (count > dropCapacity) {
      dropCapacity = Math.max(count, 512, dropCapacity * 2);
      dropPositions = new Float32Array(dropCapacity * 6);
      const shades = new Float32Array(dropPositions.length);
      for (let i = 0; i < shades.length; i += 6) {
        const scale = i % 7 / 10 + .63;
        shades.set([.20 * scale, .32 * scale, .44 * scale, .008, .02, .055], i);
      }
      rainLines.geometry.dispose();
      rainLines.geometry = new THREE.BufferGeometry();
      rainLines.geometry.setAttribute('position', new THREE.BufferAttribute(dropPositions, 3).setUsage(THREE.DynamicDrawUsage));
      rainLines.geometry.setAttribute('color', new THREE.BufferAttribute(shades, 3));
    }
    rainMat.opacity = frame.rain * (.43 + frame.night * .18);
    for (let i = 0, j = 0; i < count; i++, j += 3) {
      const x = frame.drops[j];
      const y = frame.drops[j + 1];
      const z = frame.drops[j + 2];
      const length = .28 + (i % 9) * .035;
      const k = i * 6;
      dropPositions[k] = x;
      dropPositions[k + 1] = y;
      dropPositions[k + 2] = z;
      dropPositions[k + 3] = x - length * .285;
      dropPositions[k + 4] = y + length;
      dropPositions[k + 5] = z - length * .1;
    }
    const attribute = rainLines.geometry.getAttribute('position') as THREE.BufferAttribute;
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * 6);
    attribute.needsUpdate = true;
    rainLines.geometry.setDrawRange(0, count * 2);
  }
  const updateUfo = createUfo(root, palette);
  const carY = .008; // The tire bottoms sit at model y = -.008.
  const roadShadowY = .019; // Clears drain grilles and covers, below the lamp decals.
  function updateCars(frame: Frame): void {
    const count = Math.floor(frame.cars.length / 5);
    for (const model of cars) {
      model.shell.reserve(count);
      model.trim.reserve(count);
      model.lamps.reserve(count);
    }
    vehicleShadows.reserve(count);
    headPools.reserve(count);
    redPools.reserve(count);
    redRibbons.reserve(count * 2);
    vehicleShadowMat.uniforms.strength.value = .72 - frame.night * .06 - frame.rain * .12;
    lampMat.color.setScalar(.8 + frame.night * 2.3);
    headMat.uniforms.strength.value = (.055 + frame.night * .21) * (1 + frame.rain * .7);
    headMat.uniforms.wet.value = frame.rain;
    redGroundMat.uniforms.strength.value = (.027 + frame.night * .088) * (1 + frame.rain * 2.4);
    redAirMat.uniforms.strength.value = (.075 + frame.night * .21) * (1 + frame.rain * .21);
    for (let i = 0; i + 4 < frame.cars.length; i += 5) {
      const x = frame.cars[i];
      const z = frame.cars[i + 1];
      const dir = frame.cars[i + 2];
      const model = cars[Math.floor(frame.cars[i + 3]) & 3];
      const speed = Math.abs(frame.cars[i + 4]);
      transform.position.set(x, carY, z);
      transform.scale.set(1, 1, 1);
      transform.quaternion.setFromAxisAngle(axisY, dir > 0 ? 0 : Math.PI);
      model.shell.add(transform);
      model.trim.add(transform);
      model.lamps.add(transform);

      transform.position.y = roadShadowY;
      transform.scale.set(3.7, 1, 2.04);
      vehicleShadows.add(transform);
      const headLength = 7.65;
      transform.position.set(x + dir * (1.56 + headLength * .5), .025, z);
      transform.scale.set(headLength, 1, 2.25);
      headPools.add(transform);
      const redLength = 1.30 + Math.min(speed * .23, 2.05);
      transform.position.set(x - dir * (1.55 + redLength * .5), .026, z);
      transform.scale.set(redLength, 1, 2.06);
      redPools.add(transform);
      if (speed > .25) {
        const ribbon = Math.min(speed * .40, 3.85);
        transform.scale.set(ribbon, .16, 1);
        for (const side of [-1, 1]) {
          transform.position.set(x - dir * (1.64 + ribbon * .5), model.tailHeight + carY, z + side * .465);
          redRibbons.add(transform);
        }
      }
    }
  }

  const umbrellaZ = .243;
  function limb(instances: InstanceBatch, x: number, y: number, z: number, dx: number, dy: number, scale: number): void {
    transform.position.set(x + dx * .5, y + dy * .5, z);
    limbDirection.set(dx, dy, 0);
    const length = limbDirection.length();
    transform.quaternion.setFromUnitVectors(axisY, limbDirection.multiplyScalar(1 / length));
    transform.scale.set(scale, length, scale);
    instances.add(transform);
  }
  function updatePeople(frame: Frame): void {
    const count = Math.floor(frame.people.length / 5);
    walkers.reserve(count);
    legs.reserve(count * 4);
    arms.reserve(count * 4);
    boots.reserve(count * 2);
    footShadows.reserve(count * 2);
    bags.reserve(count);
    for (const umbrella of umbrellas) umbrella.reserve(count);
    footShadowMat.uniforms.strength.value = .49 - frame.night * .07;
    coatMat.emissiveIntensity = frame.night * .17;
    legMat.emissiveIntensity = frame.night * .13;
    sleeveMat.emissiveIntensity = frame.night * .19;
    umbrellaMat.emissiveIntensity = .08 + frame.night * .36;
    for (let i = 0; i + 4 < frame.people.length; i += 5) {
      const x = frame.people[i];
      const z = frame.people[i + 1];
      const dir = frame.people[i + 2] < 0 ? -1 : 1;
      const phase = frame.people[i + 3];
      const covered = frame.people[i + 4] > .5;
      const id = i / 5;
      const stride = Math.sin(phase);
      const height = .89 + (id % 5) * .042;
      // On the roadway use paint level rather than the raised pavements.
      const onRoad = Math.abs(z) < 4.02;
      const floor = onRoad ? .021 : .18;
      const shadowY = onRoad ? roadShadowY : floor + .003;
      const rise = Math.abs(stride) * .06 * height;
      const yaw = dir === 1 ? 0 : Math.PI;
      transform.position.set(x, floor + rise * .55, z);
      transform.scale.setScalar(height);
      transform.quaternion.setFromAxisAngle(axisY, yaw);
      walkers.add(transform);
      for (const side of [-1, 1]) {
        const step = stride * side;
        const shoeX = x + step * .295 * height * dir;
        const lift = Math.max(0, Math.cos(phase) * side) * Math.abs(stride);
        const shoeY = floor + height * (.059 + lift * .115);
        const footZ = z + side * .135 * height * dir;
        const hipY = floor + .905 * height + rise * .55;
        const kneeX = (x + shoeX) * .5 + dir * height * (.064 + Math.max(0, step) * .09);
        const kneeY = (hipY + shoeY) * .5;
        limb(legs, x, hipY, footZ, kneeX - x, kneeY - hipY, height);
        limb(legs, kneeX, kneeY, footZ, shoeX - kneeX, shoeY - kneeY, height);
        transform.position.set(shoeX + .057 * height * dir, shoeY, footZ);
        transform.scale.setScalar(height);
        transform.quaternion.setFromAxisAngle(axisY, yaw);
        boots.add(transform);
        transform.position.y = shadowY;
        const contactScale = height * (1 - lift * .75);
        transform.scale.set(.45 * contactScale, 1, .27 * contactScale);
        footShadows.add(transform);

        const raised = side === 1 && covered;
        const armZ = z + side * (raised ? umbrellaZ : .22) * height * dir;
        const shoulderY = floor + 1.31 * height + rise * .55;
        const elbowX = height * (raised ? .117 : -.128 * step - .055) * dir;
        const elbowY = height * (raised ? -.21 : -.24);
        const wristX = height * (raised ? .219 : -.25 * step + .001) * dir;
        const wristY = height * (raised ? -.015 : -.44);
        limb(arms, x, shoulderY, armZ, elbowX, elbowY, height);
        limb(arms, x + elbowX, shoulderY + elbowY, armZ, wristX - elbowX, wristY - elbowY, height * .86);
        if (id % 3 === 1 && side < 0) {
          transform.position.set(x + wristX, shoulderY + wristY, armZ);
          transform.scale.setScalar(height);
          transform.quaternion.setFromAxisAngle(axisY, yaw);
          bags.add(transform);
        }
        if (raised) {
          transform.position.set(x + wristX, shoulderY + wristY + height * .319, armZ);
          transform.scale.setScalar(height);
          transform.quaternion.setFromAxisAngle(axisZ, -dir * (.085 + stride * .045));
          umbrellas[id % umbrellas.length].add(transform);
        }
      }
    }
  }

  return {
    update(frame) {
      updateCars(frame);
      updatePeople(frame);
      updateRain(frame);
      updateUfo(frame);
      for (const instances of batches) instances.upload();
    },
    dispose() {
      root.removeFromParent();
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      root.traverse((node) => {
        if (node instanceof THREE.InstancedMesh) node.dispose();
        if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments) {
          geometries.add(node.geometry);
          const material = node.material;
          if (Array.isArray(material)) for (const item of material) materials.add(item);
          else materials.add(material);
        }
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      root.clear();
    },
  };
}
