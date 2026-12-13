import * as THREE from 'three';
import type { Frame, Layer } from './types';

// The shop front and its projecting blade belong to the same business.
export const businesses = [
  ['月見軒', 'TSUKIMI', 'ラーメン'], ['猫の手', 'NEKO NO TE', '居酒屋'],
  ['サクラ', 'SAKURA', 'カラオケ'], ['喫茶 青空', 'AOZORA', '珈琲館'],
  ['一番街', 'ICHIBAN', '焼き鳥'], ['電気夢', 'DENKI', 'ゲーム'],
  ['海の幸', 'UMI', '回転寿司'], ['夜行線', 'YAKO', 'レコード'],
  ['金魚堂', 'KINGYO', '古書店'], ['花火', 'HANABI', '大衆酒場'],
  ['雪月花', 'SETSUGEKKA', '甘味処'], ['あおい', 'AOI', 'カメラ'],
  ['大黒屋', 'DAIKOKU', 'お好み焼'], ['銀河', 'GINGA', 'パチンコ'],
  ['花小路', 'HANA', '花市場'], ['新世界', 'SHINSEKAI', '劇場'],
  ['赤提灯', 'AKACHO', '串カツ'], ['木の葉', 'KONOHA', '茶屋'],
  ['南風', 'MINAMI', 'ホテル'], ['日の出', 'HINODE', '弁当'],
];

export const billboards = [
  ['東京湾', 'TOKYO BAY'], ['星の夜', 'STARRY NIGHT'], ['極楽湯', 'GOKURAKU'],
  ['夕焼け', 'SUNSET RADIO'], ['ネオン', 'NEON CITY'], ['富士山', 'FUJI'],
];

export interface Board {
  x: number; y: number; z: number; yaw: number;
  w: number; h: number; color: string; accent: string;
  labels: string[]; design: number;
}

type Pen = CanvasRenderingContext2D;
const tileW = 512, tileH = 192, cols = 4, bands = 12;
const fonts = '"Yu Gothic", "Hiragino Kaku Gothic ProN", "Meiryo", "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';

// Compare pixels rather than widths: Japanese glyphs and missing-glyph boxes can both be full em.
function hasKana(pen: Pen) {
  pen.font = `28px ${fonts}`;
  const glyph = (str: string) => {
    pen.clearRect(0, 0, 40, 40);
    pen.fillText(str, 3, 30);
    return pen.getImageData(0, 0, 40, 40).data;
  };
  const a = glyph('ア'), b = glyph('カ');
  pen.clearRect(0, 0, 40, 40);
  return a.some((n, i) => n !== b[i]);
}

/** Hand-drawn neon crests, in a two-unit square. */
function crest(p: Pen, x: number, y: number, r: number, design: number) {
  p.save();
  p.translate(x, y);
  p.scale(r, r);
  p.lineWidth = .085;
  p.beginPath();
  switch (design % 5) {
    case 0: // Noodle bowl, steam and chopsticks
      p.moveTo(-.9, 0); p.lineTo(.9, 0); p.bezierCurveTo(.6, 1, -.6, 1, -.9, 0);
      p.moveTo(-.35, .81); p.lineTo(.35, .81);
      for (const dx of [-.42, -.1, .22]) {
        p.moveTo(dx, -.23); p.bezierCurveTo(dx + .24, -.49, dx - .22, -.5, dx, -.8);
      }
      p.moveTo(.51, 0); p.lineTo(.82, -.99); p.moveTo(.61, 0); p.lineTo(1, -.85);
      break;
    case 1: // Beckoning cat
      p.moveTo(-.85, -.13); p.lineTo(-.8, -.95); p.lineTo(-.36, -.54);
      p.quadraticCurveTo(0, -.66, .36, -.54); p.lineTo(.8, -.95); p.lineTo(.85, -.13);
      p.bezierCurveTo(1.24, 1.1, -1.24, 1.1, -.85, -.13);
      for (const s of [-1, 1]) {
        p.moveTo(.18 * s, 0); p.quadraticCurveTo(.34 * s, -.25, .52 * s, 0);
        p.moveTo(0, .2); p.quadraticCurveTo(.12 * s, .46, .25 * s, .25);
        p.moveTo(.61 * s, .18); p.lineTo(1 * s, .12);
      }
      break;
    case 2: // Flower
      for (let i = 0; i < 5; i++) {
        p.rotate(Math.PI * .4); p.moveTo(0, -.17);
        p.bezierCurveTo(.86, -1.08, -.86, -1.08, 0, -.17);
      }
      break;
    case 3: // Crescent and four-point star
      p.arc(0, 0, .87, .1, 4.6);
      p.bezierCurveTo(-.58, -.28, .26, .52, .86, .09);
      p.moveTo(.46, -.93); p.lineTo(.46, -.22); p.moveTo(.14, -.57); p.lineTo(.8, -.57);
      break;
    default: // Sunrise over Fuji
      p.arc(0, -.12, .75, Math.PI * 1.03, Math.PI * 1.97);
      p.moveTo(-.98, .48); p.lineTo(-.14, -.45); p.lineTo(.14, -.45); p.lineTo(.98, .48); p.closePath();
      p.moveTo(-.43, -.12); p.lineTo(0, .04); p.lineTo(.43, -.12);
      p.moveTo(-.62, .74); p.lineTo(.62, .74);
  }
  p.stroke();
  p.restore();
}

function paint(p: Pen, board: Board, index: number, kana: boolean) {
  const { w, h, labels, color, accent, design } = board;
  const vertical = h > w;
  // Rotate tall tiles in the atlas; compensate for different aspect ratios at draw time.
  const width = 512 * Math.min(w / h, 1), height = 512 * Math.min(h / w, 1);
  const size = Math.min(width, height);
  p.save();
  p.translate(index % cols * tileW, Math.floor(index / cols) * tileH);
  if (vertical) { p.translate(tileW, 0); p.rotate(Math.PI / 2); }
  p.scale((vertical ? tileH : tileW) / width, (vertical ? tileW : tileH) / height);
  const solid = design % 4 === 2;
  // A broad backlit panel needs less luminance than a thin tube of the same hue:
  // keep its fill below the bloom threshold so dark glyphs remain readable.
  const panel = new THREE.Color(color);
  const luminance = panel.r * .213 + panel.g * .715 + panel.b * .072;
  panel.multiplyScalar(Math.min(1, .45 / luminance));
  p.fillStyle = solid ? panel.getStyle() : '#0b0a20';
  p.fillRect(0, 0, width, height);
  p.beginPath(); p.rect(0, 0, width, height); p.clip();
  p.lineCap = p.lineJoin = 'round';
  p.shadowColor = color;
  p.shadowBlur = solid ? 0 : 8;
  p.strokeStyle = solid ? '#fff5d8' : color;
  p.lineWidth = size * .032;
  p.beginPath();
  p.roundRect(size * .048, size * .048, width - size * .096, height - size * .096, size * (design % 2 ? .14 : .015));
  p.stroke();
  p.textAlign = 'center'; p.textBaseline = 'middle';
  const primary = solid ? '#190f2a' : design % 3 ? color : '#ded4ca';
  const secondary = solid ? '#fff6e4' : accent;
  const family = design % 3 === 1 ? '"Yu Mincho", "Songti SC", "SimSun", serif' : fonts;
  const latin = labels[1];
  if (vertical) {
    p.strokeStyle = secondary;
    crest(p, width * .5, width * .45, width * .31, design);
    const text = kana ? labels[2] : latin.replaceAll(' ', '');
    const pitch = (height - width) / text.length;
    const fontSize = Math.min(width * .78, pitch * .95);
    p.font = `900 ${fontSize}px ${family}`;
    p.fillStyle = primary;
    for (let i = 0; i < text.length; i++) {
      const y = width * .84 + (i + .5) * pitch;
      if (text[i] === 'ー') p.fillRect(width * .47, y - fontSize * .33, width * .06, fontSize * .66);
      else p.fillText(text[i], width / 2, y, width * .8);
    }
  } else {
    p.strokeStyle = secondary;
    crest(p, height * .51, height * .5, height * .36, design);
    const center = (width + height * .82) / 2;
    const room = width - height * 1.12;
    p.fillStyle = primary;
    p.font = `900 ${height * .58}px ${family}`;
    p.fillText(kana ? labels[0] : latin, center, height * (kana ? .41 : .52), room);
    if (kana) {
      p.fillStyle = secondary;
      p.font = `bold ${height * .14}px sans-serif`;
      p.fillText(latin.split('').join(' '), center, height * .79, room);
    }
  }
  p.restore();
}

/** A single draw call, with contiguous horizontal strips for each independently clickable sign. */
export function createSigns(parent: THREE.Group, boards: Board[]): Layer {
  const canvas = document.createElement('canvas');
  canvas.width = cols * tileW;
  const rows = Math.max(1, Math.ceil(boards.length / cols));
  canvas.height = rows * tileH;
  const pen = canvas.getContext('2d', { willReadFrequently: true })!;
  const kana = hasKana(pen);
  const positions: number[] = [], indices: number[] = [], coords: number[] = [];
  boards.forEach((b, i) => {
    paint(pen, b, i, kana);
    for (let row = 0; row < bands; row++) {
      const start = positions.length / 3;
      for (const corner of [0, 1, 2, 3]) {
        const u = corner % 2, v = (row + (corner < 2 ? 0 : 1)) / bands;
        const x = (u - .5) * b.w;
        positions.push(b.x + x * Math.cos(b.yaw), b.y + (.5 - v) * b.h, b.z - x * Math.sin(b.yaw));
        // Inset one texel from the edge to prevent adjacent tiles bleeding at grazing angles.
        const s = b.w > b.h ? u : 1 - v, t = b.w > b.h ? v : u;
        coords.push((i % cols + (1 + s * (tileW - 2)) / tileW) / cols,
          1 - (Math.floor(i / cols) + (1 + t * (tileH - 2)) / tileH) / rows);
      }
      indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3);
    }
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const geometry = new THREE.BufferGeometry();
  const uv = new THREE.Float32BufferAttribute(coords, 2);
  const tint = new THREE.BufferAttribute(new Float32Array(positions.length).fill(1), 3);
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', uv);
  geometry.setAttribute('color', tint);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, map });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Neon shop signs';
  mesh.userData.kind = 'sign';
  parent.add(mesh);
  let elapsed = 0, wasGlitch = false;
  const until = new Float64Array(boards.length);
  return {
    targets: [mesh],
    hit(hit) {
      if (hit.object === mesh && hit.faceIndex != null) until[Math.floor(hit.faceIndex / (bands * 2))] = elapsed + .85;
    },
    update(frame: Frame) {
      elapsed = frame.elapsed;
      material.color.setScalar(.84 + frame.night * .6);
      const global = frame.event === 2;
      const glitch = global || until.some(time => time > elapsed);
      if (!glitch && !wasGlitch) return;
      wasGlitch = glitch;
      const pulse = Math.floor((global ? frame.eventProgress * 1.5 : elapsed) * 22);
      boards.forEach((board, i) => {
        const active = global || until[i] > elapsed;
        const axis = board.w > board.h ? 0 : 1;
        for (let j = 0; j < bands; j++) {
          const wave = Math.sin(71 * pulse + 16 * j);
          const shift = active && wave > .25 ? wave * .054 / (axis ? rows : cols) : 0;
          const gain = active ? (pulse % 3 === 0 ? .04 : wave > .25 ? 2 : .55) : 1;
          for (let k = 0; k < 4; k++) {
            const v = (i * bands + j) * 4 + k;
            const t = v * 2 + axis;
            uv.array[t] = coords[t] + shift;
            tint.setXYZ(v, gain, gain, gain);
          }
        }
      });
      uv.needsUpdate = tint.needsUpdate = true;
    },
    dispose() {
      parent.remove(mesh);
      geometry.dispose(); material.dispose(); map.dispose();
    },
  };
}
