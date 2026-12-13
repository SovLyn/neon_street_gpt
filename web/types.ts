import type { Intersection, Object3D } from 'three';

export interface Settings {
  hour: number;
  rain: boolean;
  theme: number;
  seed: number;
  auto: boolean;
  photo: boolean;
}

export interface Actions {
  change: (patch: Partial<Settings>) => void;
  share: () => Promise<string>;
  setFilters: (chroma: boolean, grain: boolean) => void;
  exportPNG: () => void;
}

export interface Palette {
  name: string;
  neon: readonly string[];
  horizon: string;
  zenith: string;
}

/** Packed arrays are owned snapshots from the Rust simulation, in world units. */
export interface Frame {
  hour: number;
  night: number;
  rain: number;
  light: number;
  elapsed: number;
  event: number;
  eventProgress: number;
  cars: Float32Array;   // x, z, direction, color, speed
  people: Float32Array; // x, z, direction, walk phase, umbrella
  drops: Float32Array;  // x, y, z
  waves: Float32Array;  // 14 rows (z=7..20), 81 columns (x=-40..40)
  ripples: Float32Array; // x, z, age
}

export interface Layer {
  update(frame: Frame): void;
  dispose(): void;
  targets?: Object3D[];
  hit?(hit: Intersection): void;
}
