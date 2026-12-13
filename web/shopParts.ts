import * as THREE from 'three';

// Each family shares a unit primitive and one render state for the whole block.
function batch(geometry: THREE.BufferGeometry, material: THREE.Material) {
  const parts: { matrix: THREE.Matrix4; ink: THREE.ColorRepresentation }[] = [];
  const pose = new THREE.Object3D();
  let mesh: THREE.InstancedMesh | undefined;
  function add(x: number, y: number, z: number, w: number, h: number, d: number,
    ink: THREE.ColorRepresentation, yaw = 0, pitch = 0, roll = 0) {
    pose.position.set(x, y, z);
    pose.scale.set(w, h, d);
    pose.rotation.set(pitch, yaw, roll, 'YXZ');
    pose.updateMatrix();
    parts.push({ matrix: pose.matrix.clone(), ink });
  }
  return {
    add,
    mount(group: THREE.Group) {
      if (!parts.length) return;
      const instances = new THREE.InstancedMesh(geometry, material, parts.length);
      const color = new THREE.Color();
      parts.forEach(({ matrix, ink }, i) => {
        instances.setMatrixAt(i, matrix);
        instances.setColorAt(i, color.set(ink));
      });
      parts.length = 0;
      group.add(instances);
      mesh = instances;
    },
    setColor(i: number, color: THREE.Color) { mesh?.setColorAt(i, color); },
    uploadColors() { if (mesh?.instanceColor) mesh.instanceColor.needsUpdate = true; },
    dispose() {
      mesh?.removeFromParent();
      mesh?.dispose();
      geometry.dispose(); material.dispose();
    },
  };
}

function glowMask() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'white');
  gradient.addColorStop(.5, 'rgba(255,255,255,.4)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

// Four softly shaded interiors in one linear grayscale strip. Select a tile in
// the vertex stage so windows keep their single draw and normal mip filtering.
function roomMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  for (let i = 0; i < 4; i++) {
    const shade = ctx.createLinearGradient(0, 0, 0, 64);
    shade.addColorStop(0, '#aaaaaa');
    shade.addColorStop(.26, '#ffffff');
    shade.addColorStop(1, '#939393');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(0,0,0,.36)';
    if (i % 2) {
      for (let y = 0; y < i * 16; y += 6) ctx.fillRect(0, y, 64, 2);
    } else {
      const edge = i === 0 ? 0 : 48;
      ctx.fillRect(edge, 0, 16, 64);
      ctx.fillRect(edge + 5, 0, 4, 64);
      ctx.fillRect(24, 53, 18, 11);
    }
    ctx.translate(64, 0);
  }
  const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas) });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      float tile = mod(float(gl_InstanceID), 4.0);
      vMapUv.x = (tile + mix(.035, .965, uv.x)) * .25;
    `);
  };
  return material;
}

export function shopParts() {
  const wall = batch(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial());
  const round = batch(new THREE.CylinderGeometry(.5, .5, 1, 10), new THREE.MeshLambertMaterial());
  const neon = new THREE.MeshBasicMaterial();
  const bulb = new THREE.MeshBasicMaterial();
  const trim = batch(new THREE.BoxGeometry(), neon);
  const paper = batch(new THREE.SphereGeometry(.5, 10, 7), bulb);
  const dark = new THREE.Color('#182135');
  const reflected = new THREE.Color('#597497');
  const interiors = roomMaterial();
  const rooms = batch(new THREE.PlaneGeometry(), interiors);
  const panes: { tint: THREE.Color; threshold: number }[] = [];
  const glazing = batch(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
    transparent: true, opacity: .21, depthWrite: false,
  }));
  const map = glowMask();
  const spill = new THREE.MeshBasicMaterial({
    map, transparent: true, blending: THREE.AdditiveBlending, fog: false, depthWrite: false,
  });
  const halo = batch(new THREE.PlaneGeometry(), spill);
  const batches = [wall, round, rooms, trim, paper, glazing, halo];
  const tint = new THREE.Color();
  let lastNight = -1;
  return {
    box: wall.add, cylinder: round.add, light: trim.add, lantern: paper.add, glass: glazing.add, glow: halo.add,
    window(x: number, y: number, z: number, w: number, h: number, color: string, threshold: number, yaw = 0) {
      rooms.add(x, y, z, w, h, 1, dark, yaw);
      panes.push({ tint: new THREE.Color(color), threshold });
    },
    mount(group: THREE.Group) { for (const b of batches) b.mount(group); },
    update(night: number) {
      neon.color.setScalar(.5 + night * .94);
      bulb.color.setScalar(.7 + night * 1.38);
      spill.opacity = .03 + .25 * night;
      // Fade each room independently during twilight; no GPU buffer uploads at steady state.
      if (night === lastNight) return;
      lastNight = night;
      panes.forEach(({ tint: lit, threshold }, i) => {
        const on = THREE.MathUtils.smoothstep(night, threshold, threshold + .09);
        tint.copy(reflected).lerp(dark, night).lerp(lit, on);
        rooms.setColor(i, tint);
      });
      rooms.uploadColors();
    },
    dispose() {
      for (const b of batches) b.dispose();
      interiors.map?.dispose();
      map.dispose();
    },
  };
}

export type ShopParts = ReturnType<typeof shopParts>;
