import * as THREE from 'three';
import { shopParts, type ShopParts } from './shopParts';
import { billboards, businesses, createSigns, type Board } from './shopSigns';
import type { Layer, Palette } from './types';

const steel = '#383a52', iron = '#202036', silver = '#9893a5', timber = '#854946';
const walls = ['#858194', '#66678d', '#995f68', '#4e536d', '#496584', '#836b82'];
const roomLights = ['#fbc282', '#f8aa61', '#ffe5be', '#80bfef', '#7d8bd2'];
const canopy = 4.12;

interface Shop {
  x: number; z: number; w: number; h: number; depth: number; style: number;
  color: string; accent: string; design: number; random: () => number;
}

// A recessed shop floor with a counter, stocked shelves, mullions and a sliding door.
function storefront(p: ShopParts, s: Shop) {
  const { x, z, w, style, color, accent, random } = s;
  const { box, light, glass, glow } = p;
  const wood = style % 2 === 0 ? timber : steel;
  const arcade = [2, 5, 7, 11, 13, 15].includes(s.design);
  const lit = arcade || style === 4 ? '#90faff' : '#ffbf76';
  const left = x - w / 2, right = left + w;
  const door = right - 1.03;
  const counter = x - .77, span = w - 2.08;
  box(x, .16, z - .93, w, .15, 2.17, silver);
  box(x, 3.56, z - .88, w, 1.12, 2.12, wood);
  box(x, 1.64, z - 1.77, w - .17, 2.87, .12, wood);
  light(x, 1.75, z - 1.68, w - .39, 2.29, .04, arcade ? '#36255f' : style === 4 ? '#3a7897' : '#a05943');
  for (const xx of [left + .1, right - .1]) box(xx, 1.65, z - .89, .19, 2.91, 1.99, wood);
  if (arcade) {
    const count = Math.floor(span / .85);
    for (let j = 0; j < count; j++) {
      const xx = counter + span * ((j + .5) / count - .5);
      box(xx, 1.52, z - 1.16, .79, 1.95, .73, iron);
      light(xx, 1.73, z - .78, .64, .54, .03, j % 2 ? color : accent);
      light(xx, 2.31, z - .78, .74, .2, .04, j % 2 ? accent : color);
      box(xx, 1.35, z - .72, .79, .1, .36, steel);
    }
  } else if (style === 0 || style === 2 || style === 3) {
    // Wall menu slips and warm pendant lights over a noodle bar.
    for (let dx = .22; dx < span; dx += .32) {
      const xx = counter - span / 2 + dx;
      light(xx, 2.15, z - 1.6, .26, .82, .045, '#edbe86');
      box(xx, 2.21, z - 1.57, .077, .54, .03, timber);
    }
    for (let dx = .57; dx < span; dx += 1.26) {
      const xx = counter - span / 2 + dx;
      box(xx, 2.61, z - .51, .034, .59, .034, iron);
      p.lantern(xx, 2.28, z - .51, .33, .28, .33, '#ffae49');
      p.cylinder(xx, 1.3, z - .49, .36, .18, .36, silver);
    }
  } else {
    for (const y of [1.08, 1.63, 2.18]) {
      box(counter, y, z - 1.46, span, .07, .45, iron);
      for (let j = 0; j < Math.floor(span * 3); j++) {
        const h = .16 + random() * .24;
        const ink = [accent, '#ffda7d', '#82b496', color][Math.floor(random() * 4)];
        light(left + .39 + j * .32, y + h / 2, z - 1.39, .14, h, .15, ink);
      }
    }
  }
  box(counter, .68, z - .6, span, .92, .61, wood);
  box(counter, 1.17, z - .6, span + .08, .1, .72, steel);
  light(counter, 1.1, z - .27, span, .048, .06, lit);
  light(x, 2.88, z - .7, w * .88, .085, .27, lit);
  for (const xx of [door - .78, door + .78, counter, left + .26]) box(xx, 1.63, z, .085, 2.88, .14, iron);
  for (const y of [.43, 2.55, 2.95]) box(x, y, z, w - .21, .09, .13, iron);
  box(door, 1.38, z, .067, 2.31, .13, wood);
  box(door + .14, 1.28, z + .08, .04, .43, .075, silver);
  glass(x, 1.6, z - .04, w - .46, 2.68, 1, '#4b7da3');
  glow(x, .188, z + .89, w * 1.62, 4.1, 1, color, 0, -Math.PI / 2);
  glow(counter, 1.98, z + .065, span * 1.4, 2.2, 1, lit);

  if (style === 1 || style === 3) {
    // Alternating canvas panels with a folded valance.
    const count = Math.ceil(w * 2);
    for (let j = 0; j < count; j++) {
      const xx = left + (j + .5) * w / count;
      const ink = j % 2 ? '#eed2bb' : color;
      box(xx, 2.91, z + .63, w / count, .1, 1.36, ink, 0, .24);
      box(xx, 2.64, z + 1.28, w / count, .24, .075, ink);
    }
  } else if (style === 4) {
    box(x, 2.96, z + .62, w, .13, 1.27, steel);
    for (const [i, ink] of [color, '#fff8eb', accent].entries()) light(x, 2.86 + i * .091, z + 1.25, w, .08, .09, ink);
  } else {
    // Corrugated eaves, split noren curtains and strings of paper lanterns.
    box(x, 2.97, z + .62, w, .13, 1.32, iron, 0, .15);
    for (let dx = .1; dx < w; dx += .24) box(left + dx, 3.05, z + .62, .06, .055, 1.32, steel, 0, .15);
    box(door, 2.76, z + .36, 1.79, .05, .06, silver);
    for (let i = -1; i <= 1; i++) {
      const dx = door + i * .54;
      box(dx, 2.43, z + .36, .5, .66, .04, style === 0 ? '#d33e43' : '#46499e');
      light(dx, 2.42, z + .39, .18, .18, .027, '#ffe3aa', 0, 0, Math.PI / 4);
    }
    const count = Math.max(2, Math.floor(span / .88));
    for (let j = 0; j < count; j++) {
      const xx = counter + span * ((j + .5) / count - .5);
      box(xx, 2.53, z + 1.07, .16, .63, .16, iron);
      p.lantern(xx, 2.52, z + 1.07, .42, .56, .42, j % 3 === 2 ? '#ffc563' : '#ff5524');
      for (const dy of [-.15, .15]) p.cylinder(xx, 2.52 + dy, z + 1.07, .369, .019, .369, timber);
    }
  }
  if (s.design % 3 === 1) {
    // Compact drinks machine on the private strip against the wall.
    const xx = left + .62;
    box(xx, 1.02, z + .42, .93, 1.67, .72, style === 3 ? '#a92d43' : '#d4ccd0');
    light(xx, 1.39, z + .79, .79, .65, .035, '#c7efff');
    for (let j = 0; j < 5; j++) {
      for (const y of [1.28, 1.56]) box(xx + (j - 2) * .15, y, z + .815, .1, .2, .04, j % 2 ? color : wood);
    }
    light(xx + .21, .92, z + .79, .21, .1, .03, accent);
    box(xx, .47, z + .79, .63, .17, .05, iron);
  }
}

function facade(p: ShopParts, s: Shop) {
  const { x, z, w, h, depth, style, color, random } = s;
  const { box, light } = p;
  const surface = walls[style];
  const floors = Math.max(1, Math.round((h - canopy) / 2.87));
  const rise = (h - canopy) / floors;
  const balcony = style === 1 || style === 5;
  const ribbon = style === 3 || style === 4;
  const columns = Math.max(2, Math.floor((w - .32) / (ribbon ? 1.17 : 1.62)));
  const bay = (w - .68) / columns;
  box(x, canopy * .5, z - depth / 2 - .92, w, canopy, depth - 1.84, surface);
  box(x, (h + canopy) / 2, z - depth / 2, w, h - canopy, depth, surface);
  for (let i = 0; i < floors; i++) {
    const base = canopy + i * rise;
    const y = base + rise * .49;
    const wh = rise * (balcony ? .77 : ribbon ? .59 : .48);
    box(x, base, z + .07, w - .04, .13, .32, steel);
    if (ribbon) box(x, y, z + .04, w - .42, wh + .25, .11, iron);
    for (let j = 0; j < columns; j++) {
      const xx = x + (j + .5 - columns / 2) * bay;
      const span = bay * (ribbon ? .94 : .8);
      const ink = roomLights[Math.floor(random() * roomLights.length)];
      if (!ribbon) {
        box(xx, y, z + .05, span + .14, wh + .16, .11, iron);
        box(xx, y - wh / 2 - .06, z + .14, span + .24, .1, .31, silver);
      }
      p.window(xx, y, z + .114, span, wh, ink, random() * 2.1 - .17);
      if (!ribbon) box(xx, y, z + .139, .056, wh, .051, steel);
      if (style === 2 || style === 5) box(xx, y + wh * .26, z + .14, span, .055, .06, steel);
      if (style === 4 || random() < .25) {
        const shade = wh * (.1 + random() * .28);
        box(xx, y + (wh - shade) / 2, z + .16, span, shade, .055, surface);
      }
    }
    if (balcony) {
      box(x, base + .09, z + .45, w - .32, .19, 1.11, surface);
      box(x, base + .99, z + .96, w - .32, .064, .078, silver);
      box(x, base + .44, z + .96, w - .32, .52, .1, steel);
      for (let dx = .23; dx < w - .16; dx += .37) box(x - w / 2 + dx, base + .83, z + .96, .036, .36, .05, iron);
    } else if (!ribbon && i % 2 === 0) {
      const unit = x - w / 2 + 1;
      box(unit, base + .38, z + .24, 1.1, .53, .48, silver);
      for (let j = 0; j < 4; j++) box(unit - .09, base + .23 + j * .105, z + .49, .74, .048, .04, iron);
    }
    // Both end walls can be exposed above lower neighbours or at the alley.
    for (const side of [-1, 1]) {
      for (let dz = 1.42; dz < depth - .9; dz += 1.9) {
        p.window(x + side * (w / 2 + .012), y, z - dz, .98, wh * .83, roomLights[i % 5], random() * 3, side * Math.PI / 2);
      }
    }
  }
  const edge = x - w / 2 + .145;
  p.cylinder(edge, (canopy + h) / 2, z + .18, .125, h - canopy, .125, steel);
  if (style === 2) {
    for (let j = 0; j < 3; j++) box(edge + .11 * j, (canopy + h) / 2, z + .24, .056, h - canopy, .21, timber);
  } else if (ribbon) {
    light(edge, (canopy + h) / 2, z + .26, .064, h - canopy, .07, color);
    light(x, h - .19, z + .09, w - .27, .07, .13, color);
  }
}

function rooftop(p: ShopParts, s: Shop) {
  const { x, z, w, h, depth, style } = s;
  const { box, cylinder } = p;
  box(x, h + .11, z - depth / 2, w + .04, .23, depth + .13, steel);
  box(x, h + .34, z, w - .05, .28, .18, walls[style]);
  for (const side of [-1, 1]) box(x + side * (w * .5 - .1), h + .34, z - depth / 2, .18, .28, depth, walls[style]);
  const tx = x + w * .21, tz = z - depth * .58;
  box(x - .81, h + .98, tz, 1.77, 1.56, 2.25, walls[style]);
  box(x - .81, h + 1.76, tz, 1.9, .13, 2.39, iron);
  for (let j = 0; j < 5; j++) box(x - .81, h + .69 + j * .13, tz + 1.15, 1.28, .077, .08, steel);
  if (style % 2) {
    for (const side of [-1, 1]) box(tx + .55 * side, h + .63, tz, .11, .98, .96, steel);
    cylinder(tx, h + 1.89, tz, 1.63, 1.76, 1.63, silver);
    for (const dy of [1.08, 1.83, 2.7]) cylinder(tx, h + dy, tz, 1.72, .08, 1.72, iron);
  } else {
    cylinder(tx, h + 1.93, tz, .08, 3.53, .08, steel);
    for (let j = 0; j < 4; j++) box(tx, h + 2.54 + j * .28, tz, 1.95 - j * .39, .042, .04, iron);
    p.light(tx, h + 3.73, tz, .13, .14, .13, '#ff3b24');
  }
}

function signage(p: ShopParts, s: Shop, signs: Board[], rooftopLabels?: string[]) {
  const { x, z, w, h, design, color, accent, style } = s;
  const labels = businesses[design];
  function sign(board: Board) {
    const { x, y, z, w, h, yaw } = board;
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    p.box(x - dx * .145, y, z - dz * .145, w + .12, h + .12, .27, iron, yaw);
    p.light(x - dx * .18, y, z - dz * .18, w + .137, h + .137, .07, board.color, yaw);
    p.glow(x - dx * .03, y, z - dz * .03, w + 2.6, h + 2.55, 1, board.color, yaw);
    signs.push(board);
  }
  sign({ x, y: 3.62, z: z + .49, w: w - .31, h: .91, yaw: 0, labels, color, accent, design });
  if (style !== 3 || h > 10) {
    const height = Math.min(h - 4.38, 3.9 + (design % 4) * .71);
    const width = Math.min(1.29, height * .31);
    const xx = x + w / 2 - width * .5 - .29;
    const yaw = (x < 10 ? 1 : -1) * [.13, .64, .28, .93][design % 4];
    for (const dy of [.19, .81]) p.box(xx, 4.46 + height * dy, z + .72, .14, .12, 1.51, steel);
    sign({ x: xx, y: 4.46 + height / 2, z: z + 1.57, w: width, h: height, yaw,
      labels, color: accent, accent: color, design: design + 1 });
  }
  if (rooftopLabels) {
    const sz = w * .91, sy = sz * .41;
    for (const side of [-1, 1]) {
      const xx = x + sz * .36 * side;
      p.box(xx, h + 1.14, z - 1.05, .12, 2.12, .14, steel);
      p.box(xx, h + 1.1, z - 1.71, .08, .09, 2.45, steel, 0, -.83);
    }
    sign({ x, y: h + 1.03 + sy / 2, z: z - .78, w: sz, h: sy, yaw: 0, color, accent,
      labels: rooftopLabels, design: design + 3 });
  }
}

export function createShops(scene: THREE.Scene, buildings: Float32Array, palette: Palette, seed: number): Layer {
  const group = new THREE.Group();
  group.name = 'Waterfront shops';
  const parts = shopParts();
  const boards: Board[] = [];
  // The simulation owns the parcels; decoration is a stable function of seed and parcel order.
  let state = seed >>> 0;
  let billboardIndex = state;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = 0; i < buildings.length; i += 7) {
    const [x, center, w, h, depth, style, color] = buildings.subarray(i, i + 7);
    const index = i / 7;
    const shop: Shop = {
      x, z: center + depth / 2, w, h, depth, style, random,
      color: palette.neon[color],
      accent: palette.neon[index % 3 === 0 && color !== 0 ? 0 : (color + 1 + style % 3) % 4],
      design: ((seed >>> 0) + index * 7) % businesses.length,
    };
    storefront(parts, shop);
    facade(parts, shop);
    rooftop(parts, shop);
    const billboard = index % 3 === 1 || h < 9.4 ? billboards[billboardIndex++ % billboards.length] : undefined;
    signage(parts, shop, boards, billboard);
  }
  parts.mount(group);
  const signs = createSigns(group, boards);
  scene.add(group);
  return {
    targets: signs.targets,
    hit: signs.hit,
    update(frame) {
      signs.update(frame);
      parts.update(frame.night);
    },
    dispose() {
      scene.remove(group);
      parts.dispose(); signs.dispose();
    },
  };
}
